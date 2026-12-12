import { GridCell, SentinelCellDef, WatcherReceptorId } from '@app/models';

// ---------------------------------------------------------------------------
// Watcher (mirror grid)
// ---------------------------------------------------------------------------
export const WATCHER_GRID_SIZE = 5;
export const WATCHER_CELL_PX = 100;
/** Max bounces for the LEGACY layout. */
export const WATCHER_MAX_DEPTH = 20;
/** Max bounces for the TACTICAL layout (splitters fire once per pass, so beams stay short). */
export const WATCHER_TACTICAL_MAX_DEPTH = 10;
/** Half-length of a mirror line in px. */
export const WATCHER_MIRROR_HALF_LEN = 28;
/** Hit radius for receptors, splitters and emitters. */
export const WATCHER_OBJECT_RADIUS = 22;
/** Degrees a mirror rotates on a simple click. */
export const WATCHER_ANGLE_STEP = 10;
/** Pointer travel (px) before a click becomes a drag. */
export const WATCHER_DRAG_THRESHOLD_PX = 5;
/** Pause the grind sound this long after the cursor stops moving. */
export const WATCHER_DRAG_IDLE_MS = 75;
/** Minimum gap between mid-drag broadcasts. */
export const WATCHER_BROADCAST_INTERVAL_MS = 80;

/** Unstable resonance crystal: a beam striking it overloads the whole array. */
export const hazard = (row: number, col: number): GridCell => ({
    row,
    col,
    type: 'HAZARD',
});
// Cell factories: keep layouts below readable.
export const receptor = (
    row: number,
    col: number,
    receptorId: WatcherReceptorId = 'INCREMENTAL', // default to INCREMENTAL for legacy support
): GridCell => ({ row, col, type: 'RECEPTOR', receptorId });

export const emitter = (row: number, col: number, emitAngles: number[]): GridCell => ({
    row, col, type: 'EMITTER', emitAngles,
});
export const mirror = (row: number, col: number, mirrorAngle: number, locked = false): GridCell => ({
    row, col, type: 'MIRROR', mirrorAngle, locked,
});
export const blocked = (row: number, col: number): GridCell => ({ row, col, type: 'BLOCKED' });
export const splitter = (
    row: number,
    col: number,
    splitAngle = 90,
    passThrough = false,
): GridCell => ({ row, col, type: 'SPLITTER', splitAngle, passThrough });

/** The original (LEGACY) Watcher layout. Any cell not listed is EMPTY. */
export const DEFAULT_WATCHER_CELLS: readonly GridCell[] = [
    // 4 corner receptors
    receptor(0, 0),
    receptor(0, 4),
    receptor(4, 0),
    receptor(4, 4),

    emitter(0, 2, [60]),

    splitter(2, 3, 60, true),
    splitter(3, 0, 125, true),
    splitter(4, 3, 129),

    blocked(1, 3),
    blocked(3, 2),

    mirror(4, 2, 120),
    mirror(1, 4, 90),
    mirror(1, 1, 0),
    mirror(2, 4, 55),
];

export const STRATEGIC_WATCHER_CELLS: readonly GridCell[] = [
    // 4 Distinct Tactical Receptors
    receptor(0, 0, 'TRUESIGHT_ARRAY'),
    receptor(0, 4, 'BALLISTA_LINK'),
    receptor(4, 0, 'COUNTER_BATTERY'),
    receptor(4, 4, 'EARLY_WARNING'),

    // Single West-Center Emitter firing East (0°)
    emitter(2, 0, [0]),

    // Two 45° Prisms (clean orthogonal/diagonal geometry, no pass-through clutter)
    splitter(2, 2, 45, false),
    splitter(3, 1, 45, false),

    // Obstacles gating the upper-left and lower-left branches
    blocked(1, 1),
    blocked(3, 2),

    // Unstable Resonance Crystals (hitting one trips/suppresses the array)
    hazard(0, 2),
    hazard(2, 4),

    // Three Precision Mirrors (initially misaligned)
    mirror(1, 3, 20),
    mirror(3, 3, 160),
    mirror(4, 2, 75),
];

/**
 * Layout the Watcher seeds on a fresh/reset board. Swap to DEFAULT_WATCHER_CELLS to fall back to
 * the original (LEGACY, incremental receptors) puzzle; the layout is auto-detected from the grid.
 */
export const ACTIVE_WATCHER_CELLS: readonly GridCell[] = STRATEGIC_WATCHER_CELLS;

// ---------------------------------------------------------------------------
// Sentinel (conduit grid)
// ---------------------------------------------------------------------------
export const SENTINEL_GRID_SIZE = 4;

const source = (row: number, col: number, connections: string): SentinelCellDef => ({
    row, col, kind: 'SOURCE', connections,
});
const conduit = (row: number, col: number, connections: string): SentinelCellDef => ({
    row, col, kind: 'CONDUIT_BLOCK', connections,
});
const shunt = (row: number, col: number, connections = 'nsew'): SentinelCellDef => ({
    row, col, kind: 'SHUNT_PLATE', connections,
});
const ramOutput = (
    row: number,
    col: number,
    connections: string,
    outputId: NonNullable<SentinelCellDef['outputId']>,
): SentinelCellDef => ({ row, col, kind: 'RAM_OUTPUT', connections, outputId });

/**
 * The original Sentinel layout (3 outputs, 2 shunts, 8 conduits, 2 open tracks at (1,0) & (2,2)).
 * Any cell not listed is an empty track.
 */
export const DEFAULT_SENTINEL_CELLS: readonly SentinelCellDef[] = [
    source(0, 0, 's'),
    shunt(0, 3),
    ramOutput(1, 3, 'w', 'EASTERN_SEAL'),
    ramOutput(2, 3, 'w', 'PLASMA_VENT'),
    shunt(3, 0),
    ramOutput(3, 3, 'w', 'SANCTUM_OVERCHARGE'),

    conduit(0, 1, 'ew'),
    conduit(0, 2, 'sw'),
    conduit(1, 1, 'new'),
    conduit(1, 2, 'ns'),
    conduit(2, 0, 'nw'),
    conduit(2, 1, 'nes'),
    conduit(3, 1, 'esw'),
    conduit(3, 2, 'ne'),
];

/** Earlier alternate layout (2 outputs, 9 conduits), kept for experimenting. */
export const ALT_SENTINEL_CELLS: readonly SentinelCellDef[] = [
    source(0, 0, 's'),
    shunt(0, 3),
    ramOutput(1, 3, 'w', 'EASTERN_SEAL'),
    shunt(3, 0),
    ramOutput(3, 3, 'w', 'SANCTUM_OVERCHARGE'),

    conduit(0, 1, 'ew'),
    conduit(0, 2, 'sw'),
    conduit(1, 1, 'new'),
    conduit(1, 2, 'ns'),
    conduit(2, 0, 'nw'),
    conduit(2, 1, 'nes'),
    conduit(2, 3, 'esw'),
    conduit(3, 1, 'ew'),
    conduit(3, 2, 'ne'),
];
