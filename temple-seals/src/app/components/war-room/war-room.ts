import { Component, computed, inject } from '@angular/core';
import {
    DefenseDeploymentState,
    SENTINEL_OUTPUT_IDS,
    SENTINEL_OUTPUTS,
    SentinelOutputId,
    WATCHER_RECEPTORS,
    WATCHER_RECEPTOR_IDS,
} from '@app/models';
import { PuzzleTelemetryService, TempleSyncService } from '@app/services';
import { Button } from '@openng/optimus-ui/button';

@Component({
    selector: 'app-war-room',
    standalone: true,
    imports: [Button],
    templateUrl: './war-room.html',
    styleUrls: ['./war-room.css'],
})
export class WarRoomComponent {
    readonly sync = inject(TempleSyncService);
    private readonly telemetry = inject(PuzzleTelemetryService);

    // --- Watcher ---
    /** LEGACY = incremental tiers by lit count; TACTICAL = one distinct subsystem per receptor. */
    readonly watcherLayout = this.telemetry.watcherLayout;
    readonly watcherOverloaded = this.telemetry.watcherOverloaded;
    readonly activeWatcherReceptors = this.telemetry.activeWatcherReceptors;
    readonly watcherReceptors = WATCHER_RECEPTOR_IDS.map((id) => WATCHER_RECEPTORS[id]);
    /** Effective lit count (0 while overloaded); drives the LEGACY tier list. */
    readonly watcherTier = this.telemetry.watcherLit;
    readonly watcherMax = this.telemetry.watcherTotal;
    readonly watcherBadge = computed(() =>
        this.watcherLayout() === 'TACTICAL'
            ? `${this.activeWatcherReceptors().size} / ${WATCHER_RECEPTOR_IDS.length} online`
            : `Tier ${this.watcherTier()} / ${this.watcherMax()}`,
    );

    // --- Warden (azimuth glyphs aligned + damper pin overlaps) ---
    readonly wardenTier = this.telemetry.wardenAligned;
    readonly wardenMax = this.telemetry.wardenTotal;
    readonly wardenDamperCollisions = this.telemetry.wardenDamperCollisions;

    // --- Sentinel (which specific outputs are online) ---
    readonly sentinelOutputs = SENTINEL_OUTPUT_IDS.map((id) => SENTINEL_OUTPUTS[id]);
    readonly sentinelGrounded = this.telemetry.sentinelGrounded;
    readonly shuntsGrounded = this.telemetry.sentinelShunts;
    readonly shuntsTotal = this.telemetry.sentinelShuntsTotal;

    private readonly onlineOutputs = computed(() => new Set(this.telemetry.sentinelOnlineOutputs()));

    /** An output only drives its defense when it is powered AND every shunt is grounded. */
    isOutputOnline(id: SentinelOutputId): boolean {
        return this.sentinelGrounded() && this.onlineOutputs().has(id);
    }

    readonly canSealEasternPass = computed(() => this.isOutputOnline('EASTERN_SEAL'));
    readonly canTriggerCataclysm = computed(
        () => this.isOutputOnline('EASTERN_SEAL') && this.isOutputOnline('PLASMA_VENT'),
    );

    // --- Command Execution Actions ---
    dropWardenGate(): void {
        const currentDefenses = this.sync.state().defenses;
        if (currentDefenses.wardenGateDropped) return;
        if (this.wardenTier() < 1) return;
        if (!this.sync.tryConsumeAction()) return;

        const aligned = this.wardenTier();
        const collisions = this.wardenDamperCollisions();
        const descentRounds = 4 - aligned; // 3 aligned = 1 round (instant), 1 aligned = 3 rounds

        let outcome = `GATE DROPPING (${descentRounds} round${descentRounds > 1 ? 's' : ''} to close). `;
        if (collisions > 0) {
            outcome += `WARNING: ${collisions} hydraulic damper collision(s) — backfire shockwave in gatehouse!`;
        }
        else {
            outcome += 'Dampers clear — clean hydraulic descent.';
        }

        const updated: DefenseDeploymentState = {
            ...currentDefenses,
            wardenGateDropped: true,
            wardenGateOutcome: outcome,
        };
        this.sync.syncDefenses(updated);
    }

    sealEasternPass(): void {
        const currentDefenses = this.sync.state().defenses;
        if (currentDefenses.sentinelSealed || !this.canSealEasternPass()) return;
        if (!this.sync.tryConsumeAction()) return;

        this.sync.syncDefenses({ ...currentDefenses, sentinelSealed: true });
    }

    triggerCataclysm(): void {
        const currentDefenses = this.sync.state().defenses;
        if (currentDefenses.cataclysmTriggered || !this.canTriggerCataclysm()) return;
        if (!this.sync.tryConsumeAction()) return;

        this.sync.syncDefenses({
            ...currentDefenses,
            sentinelSealed: true,
            cataclysmTriggered: true,
        });
    }
}
