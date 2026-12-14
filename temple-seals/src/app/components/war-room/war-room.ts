import { Component, computed, inject } from '@angular/core';
import {
    COMBINED_DEFENSES,
    COMBINED_DEFENSE_IDS,
    CombinedDefenseState,
    DefenseDeploymentState,
    SENTINEL_OUTPUTS,
    SentinelOutputId,
    WARDEN_WALL,
    WATCHER_RECEPTORS,
    WATCHER_RECEPTOR_IDS,
    combinedDefenseState,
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
    readonly wardenWall = WARDEN_WALL;

    // --- Sentinel (which specific outputs are online) ---
    /** Only the outputs that exist on the current board. */
    readonly sentinelOutputs = computed(() =>
        this.telemetry.sentinelBoardOutputIds().map((id) => SENTINEL_OUTPUTS[id]),
    );
    readonly sentinelGrounded = this.telemetry.sentinelGrounded;
    readonly shuntsGrounded = this.telemetry.sentinelShunts;
    readonly shuntsTotal = this.telemetry.sentinelShuntsTotal;

    private readonly onlineOutputs = computed(() => new Set(this.telemetry.sentinelOnlineOutputs()));

    /** An output only drives its defense when it is powered AND every shunt is grounded. */
    isOutputOnline(id: SentinelOutputId): boolean {
        return this.sentinelGrounded() && this.onlineOutputs().has(id);
    }

    private static readonly STATE_LABELS: Record<CombinedDefenseState, string> = {
        OFFLINE: 'OFFLINE',
        TARGETING_ONLY: 'NO POWER',
        BLIND_FIRE: 'BLIND FIRE',
        FULL: 'FULLY ONLINE',
    };

    /** Heavy weapons that need Sentinel power AND Watcher targeting, with their current state. */
    readonly combinedDefenses = computed(() =>
        COMBINED_DEFENSE_IDS.map((id) => {
            const def = COMBINED_DEFENSES[id];
            const targeted =
                this.watcherLayout() === 'TACTICAL'
                    ? this.activeWatcherReceptors().has(def.targeting)
                    : this.watcherTier() >= def.legacyTier;
            const powered = this.isOutputOnline(def.power);
            const state = combinedDefenseState(powered, targeted);
            return {
                id,
                label: def.label,
                powered,
                targeted,
                state,
                stateLabel: WarRoomComponent.STATE_LABELS[state],
                rules: def.rules[state],
            };
        }),
    );

    readonly canSealEasternPass = computed(() => this.isOutputOnline('EASTERN_SEAL'));
    readonly canEmergencySeal = computed(() => this.isOutputOnline('EMERGENCY_SEAL'));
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

        let outcome = `WARDEN'S GATE SLIDING SHUT (${descentRounds} round${descentRounds > 1 ? 's' : ''} to close). `;
        if (collisions > 0) {
            outcome += `WARNING: ${collisions} hydraulic damper collision(s) — backfire shockwave in the gatehouse!`;
        }
        else {
            outcome += 'Dampers clear — clean hydraulic closure.';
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
        if (currentDefenses.sentinelSealed || currentDefenses.emergencySealed || !this.canSealEasternPass()) return;
        if (!this.sync.tryConsumeAction()) return;

        this.sync.syncDefenses({ ...currentDefenses, sentinelSealed: true });
    }

    /** Standard operation: raise the monolith back up. Not possible once it has been jammed. */
    retractEasternPass(): void {
        const currentDefenses = this.sync.state().defenses;
        if (!currentDefenses.sentinelSealed || currentDefenses.emergencySealed) return;
        if (currentDefenses.cataclysmTriggered || !this.canSealEasternPass()) return;
        if (!this.sync.tryConsumeAction()) return;

        this.sync.syncDefenses({ ...currentDefenses, sentinelSealed: false });
    }

    /** Emergency operation: 1-round slam that jams the monolith closed for good. */
    emergencySeal(): void {
        const currentDefenses = this.sync.state().defenses;
        if (currentDefenses.emergencySealed || currentDefenses.cataclysmTriggered) return;
        if (!this.canEmergencySeal()) return;
        if (!this.sync.tryConsumeAction()) return;

        this.sync.syncDefenses({ ...currentDefenses, sentinelSealed: true, emergencySealed: true });
    }

    triggerCataclysm(): void {
        const currentDefenses = this.sync.state().defenses;
        if (currentDefenses.cataclysmTriggered || !this.canTriggerCataclysm()) return;
        if (!this.sync.tryConsumeAction()) return;

        this.sync.syncDefenses({
            ...currentDefenses,
            sentinelSealed: true,
            emergencySealed: true, // the vent fuses the monolith shut
            cataclysmTriggered: true,
        });
    }
}
