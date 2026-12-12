import { Injectable, computed, inject, signal } from '@angular/core';
import { AlertService } from './alert.service';
import {
    GridCell,
    RingState,
    SentinelCell,
    ServerEnvelope,
    TempleSyncState,
    PowerDiversionState,
    DefenseDeploymentState,
    getDefaultRingState,
} from '@app/models';

@Injectable({
    providedIn: 'root',
})
export class TempleSyncService {
    private readonly alerts = inject(AlertService);
    private socket: WebSocket | null = null;
    /** INIT_* seeds sent before the socket opened; flushed on connect (latest per type wins). */
    private readonly pendingInits = new Map<string, Record<string, unknown>>();
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    readonly playerName = signal<string>('Guest');
    readonly isDm = computed(() => this.playerName().toLowerCase() === 'dm');
    readonly connected = signal<boolean>(false);
    /** True once the first FULL_STATE from the server has been applied. */
    readonly synced = signal<boolean>(false);

    readonly state = signal<TempleSyncState>({
        watcherGrid: null,
        wardenRings: getDefaultRingState(),
        sentinelGrid: null,
        actionsPerTurn: 2,
        playerActions: {},
        turnNumber: 1,
        defenses: {
            cataclysmTriggered: false,
            sentinelSealed: false,
            wardenGateDropped: false,
            wardenGateOutcome: null,
        },
        powerDiverted: { fromWarden: false, fromWatcher: false },
    });

    readonly remainingActions = computed(() => {
        if (this.isDm()) return Infinity;
        return this.state().playerActions[this.playerName()] ?? 0;
    });

    readonly canInteract = computed(() => this.isDm() || this.remainingActions() > 0);

    constructor() {
        const params = new URLSearchParams(window.location.search);
        const dmFlag = params.get('dm') === 'true';
        const playerParam = params.get('player')?.trim();

        if (dmFlag || playerParam?.toUpperCase() === 'DM') {
            this.playerName.set('DM');
        }
        else if (playerParam) {
            this.playerName.set(playerParam);
        }
        else {
            const prompted = window.prompt(
                'Enter your character/player name (e.g., Mike, Mark, Garrett):',
            );
            this.playerName.set(prompted?.trim() || 'Adventurer');
        }

        this.connect();
    }

    private connect(): void {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        // Adjust '/ws/temple' to match your Nginx proxy path or localhost:8000 during dev
        const host =
            window.location.hostname === 'localhost' ? 'localhost:5050' : window.location.host;
        const url = `${protocol}//${host}/ws/temple?player=${encodeURIComponent(this.playerName())}`;

        this.socket = new WebSocket(url);

        this.socket.onopen = () => {
            this.connected.set(true);
            for (const payload of this.pendingInits.values()) this.send(payload);
            this.pendingInits.clear();
        };

        this.socket.onmessage = (event: MessageEvent<string>) => {
            let envelope: ServerEnvelope;
            try {
                envelope = JSON.parse(event.data);
            }
            catch {
                console.warn('Ignoring malformed server message');
                return;
            }
            if (envelope.type === 'FULL_STATE' && envelope.state) {
                const { sentinelGrid } = envelope.state;
                if (sentinelGrid) {
                    envelope.state.sentinelGrid = sentinelGrid.map((rows) =>
                        rows.map((cell) => new SentinelCell(cell)),
                    );
                }

                this.state.set(envelope.state);
                this.synced.set(true);
            }
            else if (envelope.type === 'ACTION_DENIED' && envelope.reason) {
                this.alerts.actionDenied(envelope.reason);
            }
            else if (envelope.type === 'TURN_ADVANCED' && envelope.turn !== undefined) {
                this.alerts.turnAdvanced(envelope.turn);
            }
        };

        this.socket.onclose = () => {
            this.connected.set(false);
            this.synced.set(false);
            this.reconnectTimer = setTimeout(() => this.connect(), 2000);
        };
    }

    private send(payload: Record<string, unknown>): void {
        if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(payload));
        }
        else if (typeof payload['type'] === 'string' && payload['type'].startsWith('INIT_')) {
            this.pendingInits.set(payload['type'], payload);
        }
    }

    /**
     * Consumes 1 turn action before performing a discrete interaction (like starting a mirror drag,
     * clearing an obstacle, rotating a ring, or sliding a stone block).
     */
    tryConsumeAction(): boolean {
        if (this.isDm()) return true;
        if (this.remainingActions() <= 0) {
            this.alerts.outOfActions();
            return false;
        }
        this.send({ type: 'CONSUME_ACTION' });
        return true;
    }

    initWatcherIfEmpty(grid: GridCell[][]): void {
        this.send({ type: 'INIT_WATCHER_IF_EMPTY', grid });
    }

    syncWatcher(grid: GridCell[][]): void {
        this.send({ type: 'UPDATE_WATCHER', grid });
    }

    syncWarden(rings: RingState): void {
        this.send({ type: 'UPDATE_WARDEN', rings });
    }

    initSentinelIfEmpty(grid: SentinelCell[][]): void {
        this.send({ type: 'INIT_SENTINEL_IF_EMPTY', grid });
    }

    syncSentinel(grid: SentinelCell[][]): void {
        this.send({ type: 'UPDATE_SENTINEL', grid });
    }

    syncPowerDiversion(powerDiverted: PowerDiversionState): void {
        this.send({ type: 'UPDATE_POWER_DIVERSION', power_diverted: powerDiverted });
    }

    syncDefenses(defenses: DefenseDeploymentState): void {
        this.send({ type: 'UPDATE_DEFENSES', defenses });
    }

    // DM Controls
    dmAdvanceTurn(): void {
        this.send({ type: 'DM_NEW_TURN' });
    }

    dmSetActionLimit(limit: number): void {
        this.send({ type: 'DM_SET_ACTION_LIMIT', limit });
    }

    dmResetAll(): void {
        this.send({ type: 'DM_RESET_ALL' });
    }
}
