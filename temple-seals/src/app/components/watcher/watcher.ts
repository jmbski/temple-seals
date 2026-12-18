import {
    Component,
    ElementRef,
    OnDestroy,
    OnInit,
    ViewChild,
    signal,
    inject,
    effect,
    untracked,
} from '@angular/core';
import {
    ACTIVE_WATCHER_CELLS,
    WATCHER_ANGLE_STEP,
    WATCHER_BROADCAST_INTERVAL_MS,
    WATCHER_CELL_PX,
    WATCHER_DRAG_IDLE_MS,
    WATCHER_DRAG_THRESHOLD_PX,
    WATCHER_GRID_SIZE,
    WATCHER_MAX_DEPTH,
    WATCHER_MIRROR_HALF_LEN,
    WATCHER_OBJECT_RADIUS,
    WATCHER_TACTICAL_MAX_DEPTH,
} from '@app/consts';
import { GridCell, RaySegment, Vec2, WATCHER_RECEPTORS, detectWatcherLayout } from '@app/models';
import { TempleSyncService, SoundService, PuzzleTelemetryService } from '@app/services';
import { Button } from '@openng/optimus-ui/button';

/**
 * Calculates the reflected unit direction vector for a beam hitting a double-sided flat mirror.
 * @param incomingDir Normalized (or unnormalized) incoming beam direction { x, y }
 * @param mirrorAngleDeg Angle of the mirror's surface line in degrees (0 = horizontal, 90 = vertical)
 */
function reflectBeam(incomingDir: Vec2, mirrorAngleDeg: number, flip: boolean = false): Vec2 {
    // 1. Normalize incoming beam vector
    const len = Math.hypot(incomingDir.x, incomingDir.y);
    const dx = incomingDir.x / len;
    const dy = incomingDir.y / len;

    // 2. Compute mirror surface normal (perpendicular to the mirror's surface angle)
    const rad = (mirrorAngleDeg * Math.PI) / 180;
    let nx = -Math.sin(rad);
    let ny = Math.cos(rad);
    if (flip) {
        nx = Math.cos(rad);
        ny = -Math.sin(rad);
    }

    // 3. Double-sided check: ensure normal faces against the incoming beam
    let dot = dx * nx + dy * ny;
    if (dot > 0) {
        nx = -nx;
        ny = -ny;
        dot = -dot;
    }

    // 4. Law of reflection: r = d - 2(d · n)n
    return {
        x: dx - 2 * dot * nx,
        y: dy - 2 * dot * ny,
    };
}

/**
 * Splits an incoming beam into two forward-traveling rays symmetrical around the incoming direction.
 * @param incomingDir Incoming beam direction vector { x, y }
 * @param spreadDeg Half-angle between the two outgoing rays in degrees (e.g., 30 means 60° total spread)
 */
function splitBeam(incomingDir: Vec2, spreadDeg = 30): [Vec2, Vec2] {
    const len = Math.hypot(incomingDir.x, incomingDir.y);
    const dx = incomingDir.x / len;
    const dy = incomingDir.y / len;

    const rad = (spreadDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    // Rotate by -spreadDeg (left branch)
    const leftRay: Vec2 = {
        x: dx * cos + dy * sin,
        y: -dx * sin + dy * cos,
    };

    // Rotate by +spreadDeg (right branch)
    const rightRay: Vec2 = {
        x: dx * cos - dy * sin,
        y: dx * sin + dy * cos,
    };

    return [leftRay, rightRay];
}

@Component({
    selector: 'app-watcher',
    standalone: true,
    imports: [Button],
    templateUrl: './watcher.html',
    styleUrls: ['./watcher.css'],
})
export class WatcherComponent implements OnInit, OnDestroy {
    @ViewChild('gridCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
    readonly sound = inject(SoundService);

    /** Bounce limit for the current trace; depends on the grid's layout (LEGACY vs TACTICAL). */
    private maxDepth = WATCHER_MAX_DEPTH;
    /** TACTICAL only: each splitter fires at most once per raycast pass. */
    private singleSplit = false;
    private triggeredSplitters = new Set<GridCell>();
    /** True when the live (possibly mid-drag) trace strikes an unstable resonance crystal. */
    private overloadedLive = false;
    private pulseFrame: number | null = null;
    private readonly MIRROR_HALF_LEN = WATCHER_MIRROR_HALF_LEN;
    private readonly OBJECT_RADIUS = WATCHER_OBJECT_RADIUS;
    private readonly ANGLE_STEP = WATCHER_ANGLE_STEP;
    private readonly DRAG_THRESHOLD_PX = WATCHER_DRAG_THRESHOLD_PX;
    private readonly DRAG_IDLE_MS = WATCHER_DRAG_IDLE_MS;
    readonly sync = inject(TempleSyncService);
    readonly telemetry = inject(PuzzleTelemetryService);
    private lastSyncTimestamp = 0;
    private activeMirror: GridCell | null = null;
    private pointerStart: Vec2 | null = null;
    private isDragging = false;
    private dragStartPointerAngle = 0;
    private dragStartMirrorAngle = 0;

    private isMirrorMoving = false;
    private dragIdleTimer: ReturnType<typeof setTimeout> | null = null;

    readonly SIZE = WATCHER_GRID_SIZE;
    readonly CELL_PX = WATCHER_CELL_PX;
    readonly BOARD_PX = WATCHER_GRID_SIZE * WATCHER_CELL_PX;
    grid: GridCell[][] = [];
    /** Official tally: only updated when a move is committed (not mid-drag). */
    receptorTotal = signal(0);
    /** Receptors ("row,col") counted by the last committed move. */
    private committedLit = new Set<string>();
    /** Hazards ("row,col") struck as of the last committed move; non-empty means overloaded. */
    private committedHazards = new Set<string>();
    private raySegments: RaySegment[] = [];


    constructor() {
        effect(() => {
            const remoteGrid = this.sync.state().watcherGrid;
            untracked(() => {
                if (!remoteGrid) {
                    // Server has no grid (first boot or hard reset): seed it with the default board
                    this.seedDefaultGrid();
                }
                else if (!this.activeMirror) {
                    this.loadRemoteGrid(remoteGrid);
                }
            });
        });
    }

    ngOnInit(): void {
        const existingServerGrid = this.sync.state().watcherGrid;
        if (existingServerGrid) {
            this.loadRemoteGrid(existingServerGrid);
        }
        else {
            this.seedDefaultGrid();
        }
    }

    /** Adopt the server's board; its `lit` flags are the committed tally. */
    private loadRemoteGrid(remoteGrid: GridCell[][]): void {
        this.grid = structuredClone(remoteGrid);
        this.committedLit = this.collectLit(this.grid);
        this.committedHazards = this.collectHazards(this.grid);
        this.recalculateRays(false, false);
    }

    ngOnDestroy(): void {
        if (this.dragIdleTimer !== null) clearTimeout(this.dragIdleTimer);
        this.sound.stopLoop('mirrorLoop');
        this.stopPulse();
    }

    /** DM-only: restore the Watcher board to its starting layout (other puzzles are untouched). */
    reset(): void {
        if (!this.sync.isDm()) return;
        this.buildGrid();
        this.recalculateRays(true);
    }

    private seedDefaultGrid(): void {
        this.buildGrid();
        this.recalculateRays(false);
        this.sync.initWatcherIfEmpty(this.grid, this.committedHazards.size > 0);
    }

    /**
     * Builds the board from a list of cell definitions; anything not listed is EMPTY.
     * Defaults to ACTIVE_WATCHER_CELLS (see consts.ts). Cells are cloned so play never mutates the constants.
     */
    private buildGrid(cells: readonly GridCell[] = ACTIVE_WATCHER_CELLS): void {
        this.grid = Array.from({ length: this.SIZE }, (_, row) =>
            Array.from({ length: this.SIZE }, (_, col): GridCell => ({
                row,
                col,
                type: 'EMPTY',
                lit: false,
            })),
        );

        for (const def of cells) {
            this.grid[def.row][def.col] = { ...structuredClone(def), lit: false };
        }
    }

    private collectLit(grid: GridCell[][]): Set<string> {
        return new Set(
            grid.flat().filter((c) => c.type === 'RECEPTOR' && c.lit).map((c) => `${c.row},${c.col}`),
        );
    }

    private collectHazards(grid: GridCell[][]): Set<string> {
        return new Set(
            grid.flat().filter((c) => c.type === 'HAZARD' && c.lit).map((c) => `${c.row},${c.col}`),
        );
    }

    private getCanvasCoords(event: PointerEvent): Vec2 {
        const rect = this.canvasRef.nativeElement.getBoundingClientRect();
        // Scale coordinates in case the canvas is resized via CSS
        const scaleX = this.canvasRef.nativeElement.width / rect.width;
        const scaleY = this.canvasRef.nativeElement.height / rect.height;
        return {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY,
        };
    }

    private getCellCenter(cell: GridCell): Vec2 {
        return {
            x: (cell.col + 0.5) * this.CELL_PX,
            y: (cell.row + 0.5) * this.CELL_PX,
        };
    }

    onPointerDown(event: PointerEvent): void {
        if (event.button !== 0) return;

        const pos = this.getCanvasCoords(event);
        const col = Math.floor(pos.x / this.CELL_PX);
        const row = Math.floor(pos.y / this.CELL_PX);

        if (row < 0 || row >= this.SIZE || col < 0 || col >= this.SIZE) return;
        const cell = this.grid[row][col];

        if (cell.type === 'BLOCKED') {
            if (!this.sync.tryConsumeAction()) return;
            cell.type = 'EMPTY';
            this.sound.play('rubbleClear', 0.8);
            this.recalculateRays(true);
            return;
        }

        if (cell.type === 'MIRROR' && !cell.locked) {
            if (!this.sync.tryConsumeAction()) return;
            this.activeMirror = cell;
            this.pointerStart = pos;
            this.isDragging = false;
            this.sound.play('mirrorClick', 0.6);

            const center = this.getCellCenter(cell);
            this.dragStartPointerAngle =
                (Math.atan2(pos.y - center.y, pos.x - center.x) * 180) / Math.PI;
            this.dragStartMirrorAngle = cell.mirrorAngle ?? 0;

            this.canvasRef.nativeElement.setPointerCapture(event.pointerId);
        }
    }

    onPointerMove(event: PointerEvent): void {
        if (!this.activeMirror || !this.pointerStart) return;

        const pos = this.getCanvasCoords(event);

        if (!this.isDragging) {
            const dist = Math.hypot(pos.x - this.pointerStart.x, pos.y - this.pointerStart.y);
            if (dist < this.DRAG_THRESHOLD_PX) return;
            this.isDragging = true;
        }

        // Calculate relative angle change from the mirror's center
        const center = this.getCellCenter(this.activeMirror);
        const currentPointerAngle =
            (Math.atan2(pos.y - center.y, pos.x - center.x) * 180) / Math.PI;
        const angleDelta = currentPointerAngle - this.dragStartPointerAngle;
        const nextAngle = (this.dragStartMirrorAngle + angleDelta + 360) % 360;

        // Only resume audio if the angle actually changed (prevents micro-jitter triggers)
        if (Math.abs(nextAngle - (this.activeMirror.mirrorAngle ?? 0)) > 0.05) {
            if (!this.isMirrorMoving) {
                this.isMirrorMoving = true;
                this.sound.resumeLoop('mirrorLoop', 0.8);
            }

            // Reset the rolling idle-stop timer on every active movement frame
            if (this.dragIdleTimer !== null) {
                clearTimeout(this.dragIdleTimer);
            }
            this.dragIdleTimer = setTimeout(() => {
                this.isMirrorMoving = false;
                this.dragIdleTimer = null;
                this.sound.pauseLoop('mirrorLoop');
            }, this.DRAG_IDLE_MS);
        }

        this.activeMirror.mirrorAngle = nextAngle;

        const now = Date.now();
        const shouldBroadcast = now - this.lastSyncTimestamp > WATCHER_BROADCAST_INTERVAL_MS;
        if (shouldBroadcast) {
            this.lastSyncTimestamp = now;
        }
        if (this.recalculateRays(shouldBroadcast)) {
            this.sound.play('receptorLit', 0.5);
        }
    }

    onPointerUp(event: PointerEvent): void {
        if (!this.activeMirror) return;

        // Immediately cancel any pending idle timer and stop/reset the loop
        if (this.dragIdleTimer !== null) {
            clearTimeout(this.dragIdleTimer);
            this.dragIdleTimer = null;
        }
        this.isMirrorMoving = false;
        this.sound.stopLoop('mirrorLoop');

        if (!this.isDragging) {
            const current = this.activeMirror.mirrorAngle ?? 0;
            const nextStep = (Math.floor(current / this.ANGLE_STEP) + 1) * this.ANGLE_STEP;
            this.activeMirror.mirrorAngle = nextStep % 360;
        }

        if (this.canvasRef.nativeElement.hasPointerCapture(event.pointerId)) {
            this.canvasRef.nativeElement.releasePointerCapture(event.pointerId);
        }

        this.activeMirror = null;
        this.pointerStart = null;
        this.isDragging = false;

        // Drag/click is over: commit the tally (activeMirror is now null)
        if (this.recalculateRays(true)) {
            this.sound.play('receptorLit', 0.5);
        }
    }

    /**
     * Re-traces every beam and redraws. While a mirror is being dragged the receptors light up
     * live, but the official tally (the `lit` flags sent to the server) stays at the
     * last committed value until the drag is released.
     * @returns true if any receptor became lit that wasn't lit before this trace.
     */
    private recalculateRays(broadcast: boolean = true, commit: boolean = !this.activeMirror): boolean {
        const wasLit = this.collectLit(this.grid);

        this.raySegments = [];
        this.triggeredSplitters.clear();
        this.overloadedLive = false;
        this.singleSplit = detectWatcherLayout(this.grid) === 'TACTICAL';
        this.maxDepth = this.singleSplit ? WATCHER_TACTICAL_MAX_DEPTH : WATCHER_MAX_DEPTH;
        for (const row of this.grid) {
            for (const cell of row) cell.lit = false;
        }

        for (const row of this.grid) {
            for (const cell of row) {
                if (cell.type === 'EMITTER') {
                    for (const angleDeg of cell.emitAngles ?? []) {
                        const rad = (angleDeg * Math.PI) / 180;
                        this.traceContinuousRay(
                            this.getCellCenter(cell),
                            { x: Math.cos(rad), y: Math.sin(rad) },
                            0,
                            cell,
                        );
                    }
                }
            }
        }

        const receptors = this.grid.flat().filter((c) => c.type === 'RECEPTOR');
        this.receptorTotal.set(receptors.length);
        const nowLit = this.collectLit(this.grid);
        const newlyLit = [...nowLit].some((key) => !wasLit.has(key));

        if (commit) {
            this.committedLit = nowLit;
            this.committedHazards = this.collectHazards(this.grid);
        }
        this.draw();
        if (this.overloadedLive) this.startPulse();

        if (broadcast) {
            // Mid-drag, other players see the live mirror angle but the committed receptor flags
            const payload = commit
                ? this.grid
                : this.grid.map((row) =>
                    row.map((c) =>
                        c.type === 'RECEPTOR'
                            ? { ...c, lit: this.committedLit.has(`${c.row},${c.col}`) }
                            : c.type === 'HAZARD'
                                ? { ...c, lit: this.committedHazards.has(`${c.row},${c.col}`) }
                                : c,
                    ),
                );
            this.sync.syncWatcher(payload, this.committedHazards.size > 0);
        }
        return newlyLit;
    }

    private intersectSegment(origin: Vec2, dir: Vec2, p1: Vec2, p2: Vec2): number | null {
        const v1x = origin.x - p1.x;
        const v1y = origin.y - p1.y;
        const v2x = p2.x - p1.x;
        const v2y = p2.y - p1.y;
        const v3x = -dir.y;
        const v3y = dir.x;

        const dot = v2x * v3x + v2y * v3y;
        if (Math.abs(dot) < 1e-6) return null; // Parallel to mirror

        const t1 = (v2x * v1y - v2y * v1x) / dot; // Distance along ray
        const t2 = (v1x * v3x + v1y * v3y) / dot; // Position along mirror [0, 1]

        return t1 > 1e-4 && t2 >= 0 && t2 <= 1 ? t1 : null;
    }

    private intersectCircle(origin: Vec2, dir: Vec2, center: Vec2, radius: number): number | null {
        const ocx = origin.x - center.x;
        const ocy = origin.y - center.y;
        const b = ocx * dir.x + ocy * dir.y;
        const c = ocx * ocx + ocy * ocy - radius * radius;
        const disc = b * b - c;
        if (disc < 0) return null;

        const t = -b - Math.sqrt(disc);
        return t > 1e-4 ? t : null;
    }

    private intersectBounds(origin: Vec2, dir: Vec2, width: number, height: number): number | null {
        let tMin = Infinity;
        if (dir.x > 1e-6) tMin = Math.min(tMin, (width - origin.x) / dir.x);
        else if (dir.x < -1e-6) tMin = Math.min(tMin, -origin.x / dir.x);

        if (dir.y > 1e-6) tMin = Math.min(tMin, (height - origin.y) / dir.y);
        else if (dir.y < -1e-6) tMin = Math.min(tMin, -origin.y / dir.y);

        return tMin < Infinity ? tMin : null;
    }

    private intersectBox(
        origin: Vec2,
        dir: Vec2,
        minX: number,
        minY: number,
        maxX: number,
        maxY: number,
    ): number | null {
        const invDirX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : Infinity;
        const invDirY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : Infinity;

        const tx1 = (minX - origin.x) * invDirX;
        const tx2 = (maxX - origin.x) * invDirX;
        let tmin = Math.min(tx1, tx2);
        let tmax = Math.max(tx1, tx2);

        const ty1 = (minY - origin.y) * invDirY;
        const ty2 = (maxY - origin.y) * invDirY;
        tmin = Math.max(tmin, Math.min(ty1, ty2));
        tmax = Math.min(tmax, Math.max(ty1, ty2));

        // Hit occurs if boxes overlap and intersection is in front of the ray origin
        if (tmax >= Math.max(0, tmin) && tmin > 1e-4) {
            return tmin;
        }
        return null;
    }

    private traceContinuousRay(
        origin: Vec2,
        dir: Vec2,
        depth: number,
        ignoreCell?: GridCell,
    ): void {
        if (depth > this.maxDepth) return;

        const boardSize = this.SIZE * this.CELL_PX;
        let closestT = Infinity;
        let hitPoint: Vec2 | null = null;
        let hitCell: GridCell | null = null;

        // 1. Check outer canvas walls
        const wallT = this.intersectBounds(origin, dir, boardSize, boardSize);
        if (wallT !== null && wallT < closestT) {
            closestT = wallT;
            hitPoint = { x: origin.x + dir.x * wallT, y: origin.y + dir.y * wallT };
            hitCell = null;
        }

        // 2. Check all interactive cells on the grid
        for (const row of this.grid) {
            for (const cell of row) {
                if (cell.type === 'EMPTY' || cell === ignoreCell) continue;

                const cx = (cell.col + 0.5) * this.CELL_PX;
                const cy = (cell.row + 0.5) * this.CELL_PX;
                let t: number | null;

                if (cell.type === 'MIRROR' && cell.mirrorAngle !== undefined) {
                    // Intersect ray with mirror line segment
                    const rad = (cell.mirrorAngle * Math.PI) / 180;
                    const cos = Math.cos(rad) * this.MIRROR_HALF_LEN;
                    const sin = Math.sin(rad) * this.MIRROR_HALF_LEN;
                    t = this.intersectSegment(
                        origin,
                        dir,
                        { x: cx - cos, y: cy - sin },
                        { x: cx + cos, y: cy + sin },
                    );
                }
                else if (cell.type === 'BLOCKED') {
                    // Full 100x100 cell bounding box
                    const minX = cell.col * this.CELL_PX;
                    const minY = cell.row * this.CELL_PX;
                    t = this.intersectBox(
                        origin,
                        dir,
                        minX,
                        minY,
                        minX + this.CELL_PX,
                        minY + this.CELL_PX,
                    );
                }
                else {
                    // Intersect ray with circular hitbox for RECEPTOR, BLOCKED, or EMITTER
                    t = this.intersectCircle(origin, dir, { x: cx, y: cy }, this.OBJECT_RADIUS);
                }

                if (t !== null && t > 1e-4 && t < closestT) {
                    closestT = t;
                    hitPoint = { x: origin.x + dir.x * t, y: origin.y + dir.y * t };
                    hitCell = cell;
                }
            }
        }

        if (!hitPoint) return;

        // Record segment for your existing draw() method
        this.raySegments.push({ x1: origin.x, y1: origin.y, x2: hitPoint.x, y2: hitPoint.y });

        // Handle what the beam hit
        if (!hitCell || hitCell.type === 'BLOCKED' || hitCell.type === 'EMITTER') {
            return;
        }

        if (hitCell.type === 'RECEPTOR') {
            hitCell.lit = true;
            return; // Or continue tracing if receptors are translucent crystals
        }

        if (hitCell.type === 'HAZARD') {
            // Unstable resonance crystal: the beam overloads the whole array
            hitCell.lit = true;
            this.overloadedLive = true;
            return;
        }

        if (hitCell.type === 'MIRROR' && hitCell.mirrorAngle !== undefined) {
            const reflectedDir = reflectBeam(dir, hitCell.mirrorAngle);
            this.traceContinuousRay(hitPoint, reflectedDir, depth + 1, hitCell);
        }
        else if (hitCell.type === 'SPLITTER') {
            const center = this.getCellCenter(hitCell);

            // Draw incoming beam straight into the center of the crystal prism
            this.raySegments.pop(); // Replace the edge hitPoint segment added just above
            this.raySegments.push({ x1: origin.x, y1: origin.y, x2: center.x, y2: center.y });

            // A beam re-entering an already-triggered splitter dies here (prevents beam loops)
            if (this.singleSplit) {
                if (this.triggeredSplitters.has(hitCell)) return;
                this.triggeredSplitters.add(hitCell);
            }
            if (hitCell.passThrough) {
                this.traceContinuousRay(center, dir, depth + 1, hitCell);
            }

            const [rayA, rayB] = splitBeam(dir, hitCell.splitAngle ?? 90); // Adjust spread angle (e.g. 22.5, 30, 45) to fit your grid
            this.traceContinuousRay(center, rayA, depth + 1, hitCell);
            this.traceContinuousRay(center, rayB, depth + 1, hitCell);

            return;
        }
    }

    /** Unstable resonance crystal: a dull magenta diamond that pulses red when struck. */
    private drawHazard(ctx: CanvasRenderingContext2D, cx: number, cy: number, struck: boolean): void {
        const pulse = struck ? 0.5 + 0.5 * Math.sin(performance.now() / 120) : 0;
        const r = this.OBJECT_RADIUS;
        ctx.save();
        ctx.shadowColor = struck ? '#ef4444' : '#a21caf';
        ctx.shadowBlur = struck ? 12 + 20 * pulse : 6;
        ctx.fillStyle = struck
            ? `rgba(239, 68, 68, ${0.45 + 0.4 * pulse})`
            : 'rgba(162, 28, 175, 0.35)';
        ctx.strokeStyle = struck ? '#fca5a5' : '#e879f9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.75, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.75, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = struck ? '#fecaca' : '#e879f9';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('UNSTABLE', cx, cy + r + 14);
    }

    /** Keeps the struck-hazard glow animating; stops itself once nothing is overloaded. */
    private startPulse(): void {
        if (this.pulseFrame !== null) return;
        const tick = () => {
            if (!this.overloadedLive) {
                this.pulseFrame = null;
                return;
            }
            this.draw();
            this.pulseFrame = requestAnimationFrame(tick);
        };
        this.pulseFrame = requestAnimationFrame(tick);
    }

    private stopPulse(): void {
        if (this.pulseFrame !== null) cancelAnimationFrame(this.pulseFrame);
        this.pulseFrame = null;
    }

    private draw(): void {
        const ctx = this.canvasRef.nativeElement.getContext('2d')!;
        ctx.clearRect(0, 0, this.BOARD_PX, this.BOARD_PX);

        // Draw Grid Tiles
        for (let row = 0; row < this.SIZE; row++) {
            for (let col = 0; col < this.SIZE; col++) {
                const cell = this.grid[row][col];
                const x = col * this.CELL_PX;
                const y = row * this.CELL_PX;

                ctx.strokeStyle = '#1e293b';
                ctx.strokeRect(x, y, this.CELL_PX, this.CELL_PX);

                const cx = x + this.CELL_PX / 2;
                const cy = y + this.CELL_PX / 2;

                if (cell.type === 'EMITTER') {
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath();
                    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
                    ctx.fill();
                }
                else if (cell.type === 'RECEPTOR') {
                    // A lit receptor is suppressed (amber, red rim) while the array is overloaded
                    const suppressed = !!cell.lit && this.overloadedLive;
                    ctx.fillStyle = suppressed ? '#92400e' : cell.lit ? '#4ade80' : '#334155';
                    ctx.strokeStyle = suppressed ? '#ef4444' : '#94a3b8';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    const info =
                        cell.receptorId && cell.receptorId !== 'INCREMENTAL'
                            ? WATCHER_RECEPTORS[cell.receptorId]
                            : null;
                    if (info) {
                        ctx.fillStyle = cell.lit && !suppressed ? '#86efac' : '#94a3b8';
                        ctx.font = 'bold 10px sans-serif';
                        ctx.textAlign = 'center';
                        ctx.fillText(info.tileLabel, cx, cy + 36);
                    }
                }
                else if (cell.type === 'HAZARD') {
                    this.drawHazard(ctx, cx, cy, !!cell.lit);
                }
                else if (cell.type === 'BLOCKED') {
                    ctx.fillStyle = '#451a03';
                    ctx.fillRect(x, y, this.CELL_PX, this.CELL_PX);
                    ctx.fillStyle = '#fbbf24';
                    ctx.font = '12px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText('OBSTACLE', cx, cy + 4);
                }
                else if (cell.type === 'SPLITTER') {
                    ctx.save();
                    // Outer crystal ring
                    ctx.strokeStyle = '#c084fc';
                    ctx.fillStyle = 'rgba(192, 132, 252, 0.15)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(cx, cy, this.OBJECT_RADIUS - 2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    // Inner prism core
                    ctx.fillStyle = '#e9d5ff';
                    ctx.beginPath();
                    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
                else if (cell.type === 'MIRROR') {
                    ctx.strokeStyle = '#e2e8f0';
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    const rad = (cell.mirrorAngle! * Math.PI) / 180;
                    const cos = Math.cos(rad) * this.MIRROR_HALF_LEN;
                    const sin = Math.sin(rad) * this.MIRROR_HALF_LEN;
                    ctx.moveTo(cx - cos, cy - sin);
                    ctx.lineTo(cx + cos, cy + sin);
                    ctx.stroke();
                }
            }
        }

        // Draw Light Beams
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 10;
        for (const seg of this.raySegments) {
            ctx.beginPath();
            ctx.moveTo(seg.x1, seg.y1);
            ctx.lineTo(seg.x2, seg.y2);
            ctx.stroke();
        }
        ctx.shadowBlur = 0;
    }
}
