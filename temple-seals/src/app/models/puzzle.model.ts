export type SealId = 'watcher' | 'warden' | 'sentinel' | 'war-room';

// Watcher (5x5 Mirror Grid)
export type OrientRight = '\\\\';
export type OrientLeft = '/';
export type OrientNone = 'NONE';

export interface EmitterDirection {
    dirRow: number;
    dirCol: number;
}
export type DirName = 'N' | 'S' | 'W' | 'E' | 'NW' | 'NE' | 'SW' | 'SE';
export const EmitterDirs: Record<DirName, EmitterDirection> = {
    N: { dirRow: -1, dirCol: 0 },
    S: { dirRow: 1, dirCol: 0 },
    W: { dirRow: 0, dirCol: -1 },
    E: { dirRow: 0, dirCol: 1 },
    NW: { dirRow: -1, dirCol: -1 },
    NE: { dirRow: -1, dirCol: 1 },
    SW: { dirRow: 1, dirCol: -1 },
    SE: { dirRow: 1, dirCol: 1 },
};
export type MirrorOrientation = OrientLeft | OrientRight | OrientNone;
export type GridCellType = 'EMPTY' | 'EMITTER' | 'SPLITTER' | 'MIRROR' | 'RECEPTOR' | 'BLOCKED' | 'HAZARD';
export interface Vec2 {
    x: number;
    y: number;
}

export function vecDist(a: Vec2, b: Vec2): number {
    return Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));
}

export type WatcherReceptorId =
  | 'TRUESIGHT_ARRAY'
  | 'BALLISTA_LINK'
  | 'COUNTER_BATTERY'
  | 'EARLY_WARNING'
  | 'INCREMENTAL'; // INCREMENTAL represents the original legacy receptor that just incremented the 'lit' count for the war room

/** The four distinct tactical receptors (everything except the legacy INCREMENTAL one). */
export type TacticalReceptorId = Exclude<WatcherReceptorId, 'INCREMENTAL'>;

export interface WatcherReceptorDef {
    id: TacticalReceptorId;
    /** Short label printed under the receptor on the puzzle board. */
    tileLabel: string;
    /** Name of the battlefield subsystem this receptor drives in the war-room. */
    label: string;
    /** What the subsystem does while the receptor is lit and the array is not overloaded. */
    description: string;
}

/** Single source of truth for what each tactical Watcher receptor controls (board + war-room). */
export const WATCHER_RECEPTORS: Record<TacticalReceptorId, WatcherReceptorDef> = {
    TRUESIGHT_ARRAY: {
        id: 'TRUESIGHT_ARRAY',
        tileLabel: 'TRUESIGHT',
        label: 'Astral Floodlights',
        description: 'Strips magical darkness, fog and invisibility across the canyon floor.',
    },
    BALLISTA_LINK: {
        id: 'BALLISTA_LINK',
        tileLabel: 'BALLISTAE',
        label: 'Ballista Telemetry',
        description: 'Links cliffside ballistae and mortars for automated end-of-round volley fire.',
    },
    COUNTER_BATTERY: {
        id: 'COUNTER_BATTERY',
        tileLabel: 'COUNTER-BATTERY',
        label: 'Arcane Counter-Battery',
        description: 'Precision-targets Twisted siege beasts and dark thaumaturges.',
    },
    EARLY_WARNING: {
        id: 'EARLY_WARNING',
        tileLabel: 'RANGEFINDER',
        label: 'Vanguard Rangefinder',
        description: "Reveals exact distance and arrival countdown for Edrik Vane's scouts and Twisted outriders.",
    },
};

export const WATCHER_RECEPTOR_IDS = Object.keys(WATCHER_RECEPTORS) as TacticalReceptorId[];

/**
 * LEGACY: every receptor is INCREMENTAL (or has no id), so only the count of lit receptors matters.
 * TACTICAL: at least one receptor has a specific id, so each one drives its own subsystem.
 */
export type WatcherLayout = 'LEGACY' | 'TACTICAL';

export function detectWatcherLayout(grid: GridCell[][] | null | undefined): WatcherLayout {
    const tactical = grid
        ?.flat()
        .some((c) => c.type === 'RECEPTOR' && !!c.receptorId && c.receptorId !== 'INCREMENTAL');
    return tactical ? 'TACTICAL' : 'LEGACY';
}

export interface GridCell {
    row: number;
    col: number;
    type: GridCellType;
    /** Angle in degrees (0 = East, 90 = South) representing the direction the mirror surface runs along */
    mirrorAngle?: number;
    locked?: boolean;
    lit?: boolean;
    /** Angles in degrees at which the emitter fires beams */
    emitAngles?: number[];
    splitAngle?: number;
    passThrough?: boolean;
    receptorId?: WatcherReceptorId;
}

export interface RaySegment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

// --- Warden (6-Sector Celestial Rangefinder & Safety Interlock) ---
export type RingId = 'outer' | 'middle' | 'inner';

export interface RingState {
    outer: number; // 0..5 (0 = North / 0°, each step = 60°)
    middle: number; // 0..5
    inner: number; // 0..5
    damperOuter: number;
    damperMiddle: number;
    damperInner: number;
    governorTripped?: RingId | null; // Locks a ring if rotated twice in the same turn
    /** Ring most recently rotated (synced so the governor applies to every player). */
    lastRotatedRing?: RingId | null;
    /** Turn number of the most recent rotation; -1 when none yet. */
    lastRotatedTurn?: number;
}

export type RingNumbers = Omit<RingState, 'governorTripped' | 'lastRotatedRing' | 'lastRotatedTurn'>;

export function getDefaultRingState(): RingState {
    return {
        outer: 3,
        middle: 2,
        inner: 4,
        damperOuter: 5,
        damperMiddle: 5,
        damperInner: 2,
        governorTripped: null,
        lastRotatedRing: null,
        lastRotatedTurn: -1,
    };
}

// --- Sentinel (4x4 Geothermal Capacitor Bank & Load-Balancer) ---
export type SentinelTileKind =
    'SOURCE' | 'RAM_OUTPUT' | 'SHUNT_PLATE' | 'CONDUIT_BLOCK' | 'TRACK_EMPTY';

export interface ConduitConnections {
    north?: boolean;
    east?: boolean;
    south?: boolean;
    west?: boolean;
}

export class SentinelCell {
    row: number = 0;
    col: number = 0;
    kind: SentinelTileKind = 'TRACK_EMPTY';
    connections: ConduitConnections = { east: false, north: false, south: false, west: false };
    hasGuardian: boolean = false;
    outputId?: SentinelOutputId | null;
    /** Order in which this tile was energized (0 = first). Null when unpowered. */
    powerOrder?: number | null;

    private _powered: boolean = false;
    set powered(value: boolean) {
        //if (this.kind === 'SHUNT_PLATE') console.trace('powered set', value);
        this._powered = value;
    }
    get powered(): boolean {
        return this._powered;
    }

    rotation: number = 0;
    visualRotationDeg: number = 0;
    selected: boolean = false;

    constructor(init?: Partial<SentinelCell>) {
        if (init) {
            Object.assign(this, init);
        }
    }

    public getEffectiveConnections(): ConduitConnections {
        const ordered = [
            this.connections.north,
            this.connections.east,
            this.connections.south,
            this.connections.west,
        ];
        const shift = ((this.rotation % 4) + 4) % 4;
        // Rotating clockwise by 'shift' moves West (index 3) into North (index 0)
        const rotated = ordered.map((_, idx) => ordered[(idx - shift + 4) % 4]);

        return {
            north: rotated[0],
            east: rotated[1],
            south: rotated[2],
            west: rotated[3],
        };
    }

    public copyWith(changes: Partial<SentinelCell>): SentinelCell {
        return new SentinelCell(Object.assign({}, this, changes));
    }
}

/** Declarative description of a non-empty Sentinel tile; `connections` uses 'nesw' letters. */
export interface SentinelCellDef {
    row: number;
    col: number;
    kind: Exclude<SentinelTileKind, 'TRACK_EMPTY'>;
    connections: string;
    outputId?: SentinelOutputId;
}

/** Tunable Sentinel rules shared by the puzzle, the war-room and the tab summaries. */
export const SENTINEL_LIMITS = {
    /** Max conduit blocks that can be energized at once. */
    maxPoweredConduits: 5,
} as const;

export type SentinelOutputId = 'EASTERN_SEAL' | 'PLASMA_VENT' | 'SANCTUM_OVERCHARGE';
export interface SentinelOutputDef {
    id: SentinelOutputId;
    /** Short label printed on the puzzle tile. */
    tileLabel: string;
    /** Name of the defense this output drives in the war-room. */
    label: string;
    /** What the defense does while the output is online. */
    description: string;
}

/**
 * Single source of truth for what each Sentinel output controls.
 * Edit here to re-map outputs to defenses; the puzzle tiles and war-room both read from it.
 */
export const SENTINEL_OUTPUTS: Record<SentinelOutputId, SentinelOutputDef> = {
    EASTERN_SEAL: {
        id: 'EASTERN_SEAL',
        tileLabel: 'EASTERN SEAL',
        label: 'Eastern Lift-Rams',
        description: 'Raises the Eastern Monolith (2-round closure).',
    },
    PLASMA_VENT: {
        id: 'PLASMA_VENT',
        tileLabel: 'PLASMA VENT',
        label: 'Plasma Vent',
        description: 'Primes the canyon plasma purge. Combined with the Lift-Rams: Scorched Pass.',
    },
    SANCTUM_OVERCHARGE: {
        id: 'SANCTUM_OVERCHARGE',
        tileLabel: 'SANCTUM WARD',
        label: 'Sanctum Ward',
        description: 'Suppresses chamber heat and lightning surges.',
    },
};

export const SENTINEL_OUTPUT_IDS = Object.keys(SENTINEL_OUTPUTS) as SentinelOutputId[];

export interface DefenseDeploymentState {
    wardenGateDropped: boolean;
    wardenGateOutcome: string | null;
    sentinelSealed: boolean;
    cataclysmTriggered: boolean;
}

export function typedEntries<T extends object>(obj: T): [keyof T, T[keyof T]][] {
    return Object.entries(obj) as [keyof T, T[keyof T]][];
}
