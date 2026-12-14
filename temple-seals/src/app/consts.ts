import { GridCell, SentinelCellDef, SentinelLayout, WatcherReceptorId } from '@app/models';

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
    ramOutput(3, 3, 'w', 'COUNTER_BATTERY_POWER'),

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
    ramOutput(3, 3, 'w', 'COUNTER_BATTERY_POWER'),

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

/**
 * Five-output 5x5 board: 1 source, 2 shunts (both must be grounded for ANY output to work),
 * 5 outputs on the east edge and 10 conduit blocks. Outputs are placed by cost to power:
 * the middle three are cheap (~3 conduits), the outer two cost ~4, so the party has to choose.
 *
 *   row 0  PLASMA_VENT        (expensive; also needs EASTERN_SEAL to fire)
 *   row 1  BALLISTA_POWER        (cheap, powers ballistae)
 *   row 2  EASTERN_SEAL       (cheap, standard gate closure)
 *   row 3  COUNTER_BATTERY_POWER (cheap, powers counter-battery)
 *   row 4  EMERGENCY_SEAL     (expensive, permanent closure)
 *
 * Verified by random-walk search (cap 5): any single output, many pairs and some triples are
 * reachable, but never four at once. Tune `SENTINEL_LIMITS.maxPoweredConduits` to taste.
 */
export const FIVE_OUTPUT_SENTINEL_LAYOUT: SentinelLayout = {
    size: 5,
    cells: [
        source(2, 0, 'e'),
        shunt(1, 2),
        shunt(3, 2),
        ramOutput(0, 4, 'w', 'PLASMA_VENT'),
        ramOutput(1, 4, 'w', 'BALLISTA_POWER'),
        ramOutput(2, 4, 'w', 'EASTERN_SEAL'),
        ramOutput(3, 4, 'w', 'COUNTER_BATTERY_POWER'),
        ramOutput(4, 4, 'w', 'EMERGENCY_SEAL'),

        conduit(0, 1, 'ew'),
        conduit(0, 3, 'ns'),
        conduit(1, 0, 'sw'),
        conduit(1, 3, 'ne'),
        conduit(2, 2, 'nw'),
        conduit(2, 3, 'nes'),
        conduit(3, 0, 'ew'),
        conduit(3, 1, 'new'),
        conduit(4, 1, 'esw'),
        conduit(4, 3, 'nesw'),
    ],
};

/** The original three-output 4x4 board, kept as a fallback. */
export const LEGACY_SENTINEL_LAYOUT: SentinelLayout = { size: 4, cells: DEFAULT_SENTINEL_CELLS };

/**
 * Layout a fresh/reset Sentinel board is built from. To change the board size, define a layout
 * with a different `size` and point this at it; the grid and CSS follow automatically.
 */
export const ACTIVE_SENTINEL_LAYOUT: SentinelLayout = FIVE_OUTPUT_SENTINEL_LAYOUT;

/** Returns human-readable problems with a layout (empty array when it is well-formed). */
export function validateSentinelLayout(layout: SentinelLayout): string[] {
    const problems: string[] = [];
    const seen = new Set<string>();
    let sources = 0;
    for (const def of layout.cells) {
        const key = `${def.row},${def.col}`;
        if (def.row < 0 || def.row >= layout.size || def.col < 0 || def.col >= layout.size) {
            problems.push(`(${key}) is outside the ${layout.size}x${layout.size} grid`);
        }
        if (seen.has(key)) problems.push(`(${key}) is defined more than once`);
        seen.add(key);
        if (def.kind === 'SOURCE') sources++;
    }
    if (sources !== 1) problems.push(`expected exactly 1 SOURCE, found ${sources}`);
    return problems;
}

