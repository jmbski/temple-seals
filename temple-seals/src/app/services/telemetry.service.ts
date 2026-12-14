import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import {
    SENTINEL_LIMITS,
    SENTINEL_OUTPUT_IDS,
    SentinelOutputId,
    TacticalReceptorId,
    WATCHER_RECEPTOR_IDS,
    detectWatcherLayout,
} from '@app/models';
import { SoundEffectId, SoundService } from './sound.service';
import { TempleSyncService } from './temple-sync.service';

export type PuzzleKey = 'watcher' | 'warden' | 'sentinel';
export type PulseDirection = 'up' | 'down';

/**
 * Read-only progress figures for each puzzle, derived from the authoritative synced state.
 * Shared by the tab-bar summaries and the war-room so both always agree.
 */
@Injectable({ providedIn: 'root' })
export class PuzzleTelemetryService {
    private readonly sync = inject(TempleSyncService);
    private readonly sound = inject(SoundService);

    /** Which puzzle tabs are currently glowing, and whether the change was an improvement. */
    readonly pulse = signal<Record<PuzzleKey, PulseDirection | null>>({
        watcher: null,
        warden: null,
        sentinel: null,
    });

    private lastSentinel: { conduits: string[]; outputs: SentinelOutputId[] } | null = null;
    private lastOverloaded = false;
    private lastDefenses: {
        gate: boolean;
        sealed: boolean;
        emergency: boolean;
        cataclysm: boolean;
    } | null = null;
    private lastPhase: Partial<Record<PuzzleKey, { signature: string; score: number }>> = {};
    private readonly pulseTimers: Partial<Record<PuzzleKey, ReturnType<typeof setTimeout>[]>> = {};

    constructor() {
        // Detect phase changes in the synced state so every player gets feedback, whoever acted.
        effect(() => {
            const synced = this.sync.synced();
            const phases: Record<PuzzleKey, { signature: string; score: number }> = {
                watcher: {
                    // TACTICAL: which receptors are online matters, not just how many
                    signature:
                        this.watcherLayout() === 'TACTICAL'
                            ? [...this.activeWatcherReceptors()].sort().join(',')
                            : `${this.watcherLit()}`,
                    score: this.watcherLit(),
                },
                warden: {
                    signature: `${this.wardenAligned()}|${this.wardenDamperCollisions()}`,
                    score: this.wardenAligned() - this.wardenDamperCollisions() * 0.5,
                },
                sentinel: {
                    signature: `${this.sentinelOnlineOutputs().join(',')}|${this.sentinelShunts()}`,
                    score: this.sentinelOutputs() + this.sentinelShunts(),
                },
            };

            const conduits = this.sentinelPoweredConduitKeys();
            const outputs = this.sentinelOnlineOutputs();
            const defenses = this.sync.state().defenses;
            const overloaded = this.watcherOverloaded();

            untracked(() => {
                // Ignore the first state after (re)connecting; it's a baseline, not a change
                if (!synced) {
                    this.lastPhase = {};
                    this.lastSentinel = null;
                    this.lastDefenses = null;
                    this.lastOverloaded = overloaded;
                    return;
                }

                const outputsChanged = this.playSentinelSounds(conduits, outputs);
                this.playDefenseSounds(defenses);

                if (overloaded && !this.lastOverloaded) this.sound.play('arrayOverload');
                this.lastOverloaded = overloaded;

                for (const key of Object.keys(phases) as PuzzleKey[]) {
                    const previous = this.lastPhase[key];
                    const current = phases[key];
                    if (previous && previous.signature !== current.signature) {
                        // Output sounds already cover a Sentinel output change
                        const sound = key === 'sentinel' && outputsChanged ? null : 'phaseChange';
                        this.firePulse(key, current.score >= previous.score ? 'up' : 'down', sound);
                    }
                    this.lastPhase[key] = current;
                }
            });
        });
    }

    /** Conduit-set and output sounds, derived from synced state so every player hears them. */
    private playSentinelSounds(conduits: string[], outputs: SentinelOutputId[]): boolean {
        const previous = this.lastSentinel;
        this.lastSentinel = { conduits, outputs };
        if (!previous) return false;

        if (previous.conduits.join('|') !== conduits.join('|')) {
            const sound: SoundEffectId =
                conduits.length > previous.conduits.length
                    ? 'conduitsUp'
                    : conduits.length < previous.conduits.length
                        ? 'conduitsDown'
                        : 'conduitsShift';
            this.sound.play(sound, 0.7);
        }

        const gained = outputs.some((id) => !previous.outputs.includes(id));
        const lost = previous.outputs.some((id) => !outputs.includes(id));
        if (gained || lost) {
            // Slight delay so the output sound follows the conduit sound instead of masking it
            setTimeout(() => this.sound.play(gained ? 'outputOnline' : 'outputOffline', 0.8), 180);
        }
        return gained || lost;
    }

    private playDefenseSounds(defenses: {
        wardenGateDropped: boolean;
        sentinelSealed: boolean;
        emergencySealed: boolean;
        cataclysmTriggered: boolean;
    }): void {
        const current = {
            gate: defenses.wardenGateDropped,
            sealed: defenses.sentinelSealed,
            emergency: defenses.emergencySealed,
            cataclysm: defenses.cataclysmTriggered,
        };
        const previous = this.lastDefenses;
        this.lastDefenses = current;
        if (!previous) return;

        if (current.cataclysm && !previous.cataclysm) this.sound.play('cataclysmAlarm');
        else if (current.emergency && !previous.emergency) this.sound.play('emergencySeal');
        else if (current.sealed && !previous.sealed) this.sound.play('passSeal');
        if (current.gate && !previous.gate) this.sound.play('gateDrop');
    }

    private firePulse(
        key: PuzzleKey,
        direction: PulseDirection,
        sound: SoundEffectId | null = 'phaseChange',
    ): void {
        this.pulseTimers[key]?.forEach(clearTimeout);
        this.setPulse(key, null);
        if (sound) this.sound.play(sound, 0.6);
        this.pulseTimers[key] = [
            // Brief gap so a back-to-back change restarts the CSS animation
            setTimeout(() => this.setPulse(key, direction), 30),
            setTimeout(() => this.setPulse(key, null), 1500),
        ];
    }

    private setPulse(key: PuzzleKey, value: PulseDirection | null): void {
        this.pulse.update((current) => ({ ...current, [key]: value }));
    }

    // --- Watcher: receptors lit ---
    readonly watcherTotal = computed(() => {
        const grid = this.sync.state().watcherGrid;
        const total = grid?.flat().filter((cell) => cell.type === 'RECEPTOR').length ?? 0;
        return total || 4;
    });

    /** LEGACY (incremental tiers) or TACTICAL (distinct receptors), detected from the synced grid. */
    readonly watcherLayout = computed(() => detectWatcherLayout(this.sync.state().watcherGrid));

    /** A beam is striking an unstable resonance crystal: every receptor output is offline. */
    readonly watcherOverloaded = computed(() => this.sync.state().arrayOverloaded);

    /** Receptors whose beam reaches them, regardless of overload. */
    private readonly watcherReceptorsLit = computed(
        () =>
            this.sync.state().watcherGrid?.flat().filter((cell) => cell.type === 'RECEPTOR' && cell.lit) ??
            [],
    );

    /** Effective lit count: zero while the array is overloaded. */
    readonly watcherLit = computed(() =>
        this.watcherOverloaded() ? 0 : this.watcherReceptorsLit().length,
    );

    /** Receptors lit by the beam, even if overload is currently suppressing them. */
    readonly watcherLitRaw = computed(() => this.watcherReceptorsLit().length);

    /** TACTICAL receptors currently driving their subsystem; empty while overloaded. */
    readonly activeWatcherReceptors = computed<Set<TacticalReceptorId>>(() => {
        const active = new Set<TacticalReceptorId>();
        if (this.watcherLayout() !== 'TACTICAL' || this.watcherOverloaded()) return active;
        for (const cell of this.watcherReceptorsLit()) {
            const id = cell.receptorId as TacticalReceptorId | undefined;
            if (id && WATCHER_RECEPTOR_IDS.includes(id)) active.add(id);
        }
        return active;
    });

    // --- Warden: azimuth glyphs aligned + damper pin overlaps ---
    readonly wardenTotal = 3;

    readonly wardenAligned = computed(() => {
        const rings = this.sync.state().wardenRings;
        return Number(rings.outer === 0) + Number(rings.middle === 0) + Number(rings.inner === 0);
    });

    /** Number of overlapping damper pin pairs (0..3). */
    readonly wardenDamperCollisions = computed(() => {
        const { damperOuter, damperMiddle, damperInner } = this.sync.state().wardenRings;
        return (
            Number(damperOuter === damperMiddle) +
            Number(damperMiddle === damperInner) +
            Number(damperOuter === damperInner)
        );
    });

    // --- Sentinel: outputs, shunts and conduit budget ---
    readonly sentinelOutputs = computed(
        () =>
            this.sync
                .state()
                .sentinelGrid?.flat()
                .filter((tile) => tile.kind === 'RAM_OUTPUT' && tile.powered).length ?? 0,
    );

    /** "row,col" keys of every powered conduit block, sorted, for change detection. */
    readonly sentinelPoweredConduitKeys = computed(() =>
        (this.sync.state().sentinelGrid ?? [])
            .flat()
            .filter((tile) => tile.kind === 'CONDUIT_BLOCK' && tile.powered)
            .map((tile) => `${tile.row},${tile.col}`)
            .sort(),
    );

    readonly sentinelShuntsTotal = computed(
        () =>
            this.sync.state().sentinelGrid?.flat().filter((tile) => tile.kind === 'SHUNT_PLATE')
                .length ?? 2,
    );

    readonly sentinelShunts = computed(
        () =>
            this.sync
                .state()
                .sentinelGrid?.flat()
                .filter((tile) => tile.kind === 'SHUNT_PLATE' && tile.powered && tile.hasGuardian)
                .length ?? 0,
    );

    readonly sentinelConduits = computed(
        () =>
            this.sync
                .state()
                .sentinelGrid?.flat()
                .filter((tile) => tile.kind === 'CONDUIT_BLOCK' && tile.powered).length ?? 0,
    );

    /** Outputs that actually exist on the current board, in SENTINEL_OUTPUTS order. */
    readonly sentinelBoardOutputIds = computed<SentinelOutputId[]>(() => {
        const present = new Set(
            (this.sync.state().sentinelGrid ?? [])
                .flat()
                .filter((tile) => tile.kind === 'RAM_OUTPUT' && tile.outputId)
                .map((tile) => tile.outputId as SentinelOutputId),
        );
        // Before the board syncs (or if it has no outputs), show every defined output
        return present.size ? SENTINEL_OUTPUT_IDS.filter((id) => present.has(id)) : SENTINEL_OUTPUT_IDS;
    });

    readonly sentinelOutputsTotal = computed(() => this.sentinelBoardOutputIds().length);
    readonly sentinelMaxConduits = SENTINEL_LIMITS.maxPoweredConduits;

    /** Which specific outputs are currently powered. */
    readonly sentinelOnlineOutputs = computed<SentinelOutputId[]>(() =>
        (this.sync.state().sentinelGrid ?? [])
            .flat()
            .filter((tile) => tile.kind === 'RAM_OUTPUT' && tile.powered && tile.outputId)
            .map((tile) => tile.outputId as SentinelOutputId),
    );

    /** True when every shunt plate is powered and has a Guardian posted. */
    readonly sentinelGrounded = computed(
        () => this.sentinelShuntsTotal() > 0 && this.sentinelShunts() === this.sentinelShuntsTotal(),
    );

    /** Defenses the war-room has fired so far (gate dropped, pass sealed). */
    readonly defensesDeployed = computed(() => {
        const defenses = this.sync.state().defenses;
        return (
            Number(defenses.wardenGateDropped) +
            Number(defenses.sentinelSealed || defenses.emergencySealed || defenses.cataclysmTriggered)
        );
    });
    readonly defensesTotal = 2;
}
