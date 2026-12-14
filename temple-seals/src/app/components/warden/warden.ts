import {
    Component,
    computed,
    effect,
    inject,
    signal,
    untracked,
} from '@angular/core';
import { UpperCasePipe } from '@angular/common';
import { RingId, RingState, getDefaultRingState, RingNumbers, typedEntries } from '@app/models';
import { TempleSyncService, SoundService, SoundEffectId } from '@app/services';

function toRingNumbers(ringState: RingState): RingNumbers {
    const numbers = Object.assign({}, ringState);
    delete numbers.governorTripped;
    delete numbers.lastRotatedRing;
    delete numbers.lastRotatedTurn;
    return numbers;
}
import { Button } from '@openng/optimus-ui/button';

type PieceKey = keyof RingNumbers;
const RING_IDS: RingId[] = ['outer', 'middle', 'inner'];
const RING_TITLES: Record<RingId, string> = {
    outer: 'Outer Flywheel',
    middle: 'Middle Vernier',
    inner: 'Inner Escapement',
};
/** Where each of the six movable pieces sits on the diagram. */
const PIECES: Record<PieceKey, { kind: 'glyph' | 'pin'; ring: RingId; radius: number }> = {
    outer: { kind: 'glyph', ring: 'outer', radius: 155 },
    middle: { kind: 'glyph', ring: 'middle', radius: 112 },
    inner: { kind: 'glyph', ring: 'inner', radius: 69 },
    damperOuter: { kind: 'pin', ring: 'outer', radius: 155 },
    damperMiddle: { kind: 'pin', ring: 'middle', radius: 112 },
    damperInner: { kind: 'pin', ring: 'inner', radius: 69 },
};

export interface RotationEffect {
    kind: 'glyph' | 'pin';
    text: string;
}

/** A ghost marker showing where a piece will land if the hovered button is pressed. */
export interface GhostPiece {
    key: PieceKey;
    kind: 'glyph' | 'pin';
    radius: number;
    toDeg: number;
    arcPath: string;
    arcRadius: number;
    steps: number;
    label: string;
    bumped: boolean;
}

@Component({
    selector: 'app-warden',
    standalone: true,
    templateUrl: './warden.html',
    styleUrls: ['./warden.css'],
    imports: [Button, UpperCasePipe],
})
export class WardenComponent {

    readonly sync = inject(TempleSyncService);
    readonly sound = inject(SoundService);

    readonly sectors: number = 12;
    readonly sectorDegrees: number = 360 / this.sectors;
    readonly SECTOR_INDICES: number[] = Array.from({ length: this.sectors + 1 }, (_, i) => i);

    rings = signal<RingState>(getDefaultRingState());
    // Unwrapped visual angles in degrees (can exceed 360 or go negative for smooth CSS transitions)
    public visual = signal<RingNumbers>(this.getDefaultVisualState());

    public ringOffsets: Record<RingId, Partial<RingNumbers>> = {
        outer: { outer: 1, middle: 2, damperMiddle: -1, damperOuter: 1 },
        middle: { middle: 1, inner: -1, damperInner: -1, damperMiddle: 1 },
        inner: { inner: 1, outer: -1, damperOuter: 1, damperInner: 1 },
    };

    /** Hovered/focused rotate button, used to preview the result on the diagram. */
    preview = signal<{ ring: RingId; delta: 1 | -1 } | null>(null);

    /** Static, rule-derived description of what each button does (built from ringOffsets). */
    readonly controls = RING_IDS.map((ring) => ({
        ring,
        title: RING_TITLES[ring],
        ccw: this.describeEffects(ring, -1),
        cw: this.describeEffects(ring, 1),
    }));

    /** 'jammed' = already tripped this round; 'trips' = pressing again would jam it. */
    previewBlock = computed<'jammed' | 'trips' | null>(() => {
        const p = this.preview();
        if (!p) return null;
        const current = this.rings();
        if (current.lastRotatedTurn !== this.sync.state().turnNumber) return null;
        if (current.governorTripped === p.ring) return 'jammed';
        return current.lastRotatedRing === p.ring ? 'trips' : null;
    });

    ghosts = computed<GhostPiece[]>(() => {
        const p = this.preview();
        if (!p || this.previewBlock()) return [];
        const current = this.rings();
        const { next, bumped } = this.applyRotation(current, p.ring, p.delta);

        const ghosts: GhostPiece[] = [];
        for (const key of Object.keys(PIECES) as PieceKey[]) {
            if (next[key] === current[key]) continue;

            // Shortest signed step count (CW positive)
            let steps = (((next[key] - current[key]) % this.sectors) + this.sectors) % this.sectors;
            if (steps > this.sectors / 2) steps -= this.sectors;
            if (steps === this.sectors / 2) steps *= p.delta;

            const { kind, radius } = PIECES[key];
            const arcRadius = radius + (kind === 'pin' ? 8 : -8);
            ghosts.push({
                key,
                kind,
                radius,
                toDeg: next[key] * this.sectorDegrees,
                arcPath: this.arcPath(
                    arcRadius,
                    current[key] * this.sectorDegrees,
                    next[key] * this.sectorDegrees,
                    steps > 0,
                ),
                arcRadius,
                steps,
                label: `${Math.abs(steps)}`,
                bumped: bumped.includes(key),
            });
        }
        return ghosts;
    });

    setPreview(ring: RingId, delta: 1 | -1): void {
        this.preview.set({ ring, delta });
    }

    clearPreview(): void {
        this.preview.set(null);
    }

    /** Pure rotation rules: where every piece ends up, including pins shoved by a glyph. */
    private applyRotation(
        current: RingState,
        ring: RingId,
        delta: 1 | -1,
    ): { next: RingState; bumped: PieceKey[] } {
        const wrap = (val: number, step: number) =>
            (((val + step) % this.sectors) + this.sectors) % this.sectors;

        const offsets: Record<string, number> = this.ringOffsets[ring];
        const numbers: Record<string, number> = toRingNumbers(current);
        const newValues: Record<string, number> = {};

        for (const [key, value] of typedEntries(numbers)) {
            const offset = offsets[key];
            if (typeof offset !== 'number') continue;
            newValues[key] = wrap(value, delta * offset);
        }

        const next: RingState = Object.assign({}, current, newValues);

        // Bump rule: a glyph landing on its own ring's pin shoves the pin one sector further
        const bumped: PieceKey[] = [];
        for (const [glyph, pin] of [
            ['outer', 'damperOuter'],
            ['middle', 'damperMiddle'],
            ['inner', 'damperInner'],
        ] as [PieceKey, PieceKey][]) {
            if (next[pin] === next[glyph]) {
                next[pin] = wrap(next[glyph], delta);
                bumped.push(pin);
            }
        }
        return { next, bumped };
    }

    /** Plain-language list of what turning a ring in one direction does to every piece. */
    private describeEffects(ring: RingId, delta: 1 | -1): RotationEffect[] {
        const offsets: Record<string, number> = this.ringOffsets[ring];
        const effects: RotationEffect[] = [];
        for (const key of Object.keys(PIECES) as PieceKey[]) {
            const offset = offsets[key];
            if (typeof offset !== 'number') continue;
            const { kind, ring: owner } = PIECES[key];
            const steps = delta * offset;
            const name = owner.charAt(0).toUpperCase() + owner.slice(1);
            effects.push({
                kind,
                text: `${name} ${kind === 'glyph' ? 'glyph' : 'pin'}: ${Math.abs(steps)} ${steps > 0 ? 'CW' : 'CCW'}`,
            });
        }
        // Glyphs first, then pins
        return effects.sort((a, b) => Number(a.kind === 'pin') - Number(b.kind === 'pin'));
    }

    /** SVG arc along a ring radius between two angles (0° = North, clockwise). */
    private arcPath(radius: number, fromDeg: number, toDeg: number, clockwise: boolean): string {
        const point = (deg: number) => {
            const rad = (deg * Math.PI) / 180;
            return `${(radius * Math.sin(rad)).toFixed(2)} ${(-radius * Math.cos(rad)).toFixed(2)}`;
        };
        return `M ${point(fromDeg)} A ${radius} ${radius} 0 0 ${clockwise ? 1 : 0} ${point(toDeg)}`;
    }

    // Computed Damper positions (0..5)
    damperPositions = computed(() => {
        const current = this.rings();
        return {
            outer: current.damperOuter,
            middle: current.damperMiddle,
            inner: current.damperInner,
        };
    });

    // True if any two damper pins occupy the same 60° sector
    hasDamperCollision = computed(() => {
        const dampers = this.damperPositions();
        return (
            dampers.outer === dampers.middle ||
            dampers.middle === dampers.inner ||
            dampers.outer === dampers.inner
        );
    });

    azimuthsAligned = computed(() => {
        const current = this.rings();
        return current.outer === 0 && current.middle === 0 && current.inner === 0;
    });

    constructor() {
        effect(() => {
            const remoteRings = this.sync.state().wardenRings;
            if (remoteRings) {
                untracked(() => {
                    this.rings.set({ ...remoteRings });
                    this.visual.update((vis) => {
                        return {
                            outer: this.stepVisualAngle(vis.outer, remoteRings.outer),
                            middle: this.stepVisualAngle(vis.middle, remoteRings.middle),
                            inner: this.stepVisualAngle(vis.inner, remoteRings.inner),
                            damperOuter: this.stepVisualAngle(
                                vis.damperOuter,
                                remoteRings.damperOuter,
                            ),
                            damperMiddle: this.stepVisualAngle(
                                vis.damperMiddle,
                                remoteRings.damperMiddle,
                            ),
                            damperInner: this.stepVisualAngle(
                                vis.damperInner,
                                remoteRings.damperInner,
                            ),
                        };
                    });
                });
            }
        });
    }

    private getDefaultVisualState(): RingNumbers {
        return {
            outer: this.rings().outer * this.sectorDegrees,
            middle: this.rings().middle * this.sectorDegrees,
            inner: this.rings().inner * this.sectorDegrees,
            damperOuter: this.rings().damperOuter * this.sectorDegrees,
            damperMiddle: this.rings().damperMiddle * this.sectorDegrees,
            damperInner: this.rings().damperInner * this.sectorDegrees,
        };
    }

    private stepVisualAngle(currentVisualDeg: number, targetSector: number): number {
        const targetModDeg =
            (((targetSector % this.sectors) + this.sectors) % this.sectors) * this.sectorDegrees;
        const currentModDeg = ((currentVisualDeg % 360) + 360) % 360;

        // Shortest signed difference in range (-180, 180]
        let delta = targetModDeg - currentModDeg;
        if (delta > 180) delta -= 360;
        if (delta <= -180) delta += 360;

        return currentVisualDeg + delta;
    }

    rotate(ring: RingId, delta: 1 | -1): void {
        const current = this.rings();
        const currentTurn = this.sync.state().turnNumber;
        const rotatedThisTurn = current.lastRotatedTurn === currentTurn;

        // Ring is already jammed for this round
        if (current.governorTripped === ring && rotatedThisTurn) return;

        if (!this.sync.tryConsumeAction()) return;

        // "Haste" safety governor: two consecutive inputs on the same flywheel (either direction, by anyone, same round) jam it.
        // Coupled rings that move as a side effect never count, only the ring the player pressed.
        if (rotatedThisTurn && current.lastRotatedRing === ring) {
            const trippedState: RingState = { ...current, governorTripped: ring };

            this.sound.play('governorJam');

            this.rings.set(trippedState);
            this.sync.syncWarden(trippedState);
            return;
        }

        const { next, bumped } = this.applyRotation(current, ring, delta);
        const updated: RingState = Object.assign({}, next, {
            governorTripped: null,
            lastRotatedRing: ring,
            lastRotatedTurn: currentTurn,
        });

        this.rings.set(updated);
        const sound: SoundEffectId = delta > 0 ? 'ringTurnCW' : 'ringTurnCCW';
        this.sound.play(sound);
        if (bumped.length) setTimeout(() => this.sound.play('pinBump', 0.8), 150);
        this.sync.syncWarden(updated);
    }

    reset(): void {
        if (!this.sync.isDm()) return;
        const initial: RingState = getDefaultRingState();
        this.rings.set(initial);
        this.visual.set(this.getDefaultVisualState());
        this.sync.syncWarden(initial);
    }
}
