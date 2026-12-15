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
        tileLabel: 'LAMPS',
        label: 'Lamps of Revelation',
        description: 'Thaumic lamps flood the canyon floor, stripping magical darkness, fog and invisibility.',
    },
    BALLISTA_LINK: {
        id: 'BALLISTA_LINK',
        tileLabel: 'BALLISTA AIM',
        label: 'Ballista Targeting',
        description:
            'Feeds firing solutions to the cliffside ballistae. Targeting only: the Sentinel must power them, and without this link they fire blind.',
    },
    COUNTER_BATTERY: {
        id: 'COUNTER_BATTERY',
        tileLabel: 'COUNTER AIM',
        label: 'Counter-Battery Targeting',
        description:
            'Locks onto Twisted siege beasts and dark thaumaturges. Targeting only: the Sentinel must power the battery, and without this lock it fires blind.',
    },
    EARLY_WARNING: {
        id: 'EARLY_WARNING',
        tileLabel: 'FARWATCH',
        label: 'Farwatch Array',
        description: 'Reveals exact distance and arrival countdown for Edrik Vane\'s scouts and Twisted outriders.',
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

// --- Warden (12-Sector Celestial Rangefinder & Safety Interlock) ---

/** Placeholder stats for the Warden's Gate (granite leaves) (shown as text; the app does not track wall HP). */
export const WARDEN_WALL = {
    hp: 100,
    damageThreshold: 15,
    /** The Warden's Aegis stays up while the wall's HP is above this. */
    aegisHpFloor: 50,
    /** Aligned azimuth glyphs needed before the Warden's Aegis emitters come online. */
    aegisMinTier: 2,
} as const;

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

/** A complete Sentinel board: the grid is `size` x `size`; any cell not listed is an open track. */
export interface SentinelLayout {
    size: number;
    cells: readonly SentinelCellDef[];
}

export type SentinelOutputId =
    | 'BALLISTA_POWER'
    | 'COUNTER_BATTERY_POWER'
    | 'EASTERN_SEAL'
    | 'EMERGENCY_SEAL'
    | 'PLASMA_VENT';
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
    // Heavy weapon power feeds. Each pairs with a Watcher targeting receptor (see COMBINED_DEFENSES).
    BALLISTA_POWER: {
        id: 'BALLISTA_POWER',
        tileLabel: 'BALLISTA PWR',
        label: 'Ballista Power Feed',
        description:
            'Powers the cliffside heavy ballistae from the Geomantic Conduit Network. Fires blind (reduced accuracy, no friend/foe sorting) until the Watcher supplies targeting.',
    },
    COUNTER_BATTERY_POWER: {
        id: 'COUNTER_BATTERY_POWER',
        tileLabel: 'BATTERY PWR',
        label: 'Counter-Battery Power Feed',
        description:
            'Powers the arcane counter-battery. Fires blind (random targets) until the Watcher supplies a target lock.',
    },
    EASTERN_SEAL: {
        id: 'EASTERN_SEAL',
        tileLabel: 'GATE RAMS',
        label: 'Sentinel\'s Gate Lift-Rams',
        description:
            'Standard operation: parts a hidden fissure in the eastern roadbed and raises the basalt-and-adamantine Sentinel\'s Gate into the cliff-wall grooves over 2 rounds. Can be lowered again while the rams are powered.',
    },
    EMERGENCY_SEAL: {
        id: 'EMERGENCY_SEAL',
        tileLabel: 'ETERNAL SEAL',
        label: 'The Eternal Seal',
        description:
            'Emergency operation: slams the Sentinel\'s Gate shut in 1 round, sacrificing its geomantic articulation enchantments and binding it permanently to the surrounding bedrock. The pass can only be reopened by extensive excavation or reconstruction.',
    },
    PLASMA_VENT: {
        id: 'PLASMA_VENT',
        tileLabel: 'FINAL EDICT',
        label: 'The Final Edict',
        description:
            'Ultimate contingency. Ruptures the containment enchantments of the Geomantic Reservoir, loosing geothermal heat and uncontrolled thaumic energy across the canyon pocket between the Warden\'s Gate and Sentinel\'s Gate. Destroys everything there (friend and foe alike), and the pass is left collapsed, fused and vitrified. Irreversible. Requires the Lift-Rams powered too.',
    },
};

// --- Combined defenses: Sentinel power + Watcher targeting ---
export type CombinedDefenseId = 'BALLISTAE' | 'COUNTER_BATTERY';

/**
 * OFFLINE:        neither side active.
 * TARGETING_ONLY: Watcher solution held, but nothing powers the weapon (cannot fire).
 * BLIND_FIRE:     Sentinel powers the weapon with no targeting (fires, but poorly).
 * FULL:           powered AND targeted.
 */
export type CombinedDefenseState = 'OFFLINE' | 'TARGETING_ONLY' | 'BLIND_FIRE' | 'FULL';

export interface CombinedDefenseDef {
    id: CombinedDefenseId;
    label: string;
    /** Sentinel output that powers it. */
    power: SentinelOutputId;
    /** Watcher receptor that targets it. */
    targeting: TacticalReceptorId;
    /** LEGACY Watcher layout: the lit-receptor tier that counts as targeting. */
    legacyTier: number;
    /** Short placeholder rules per state, shown to players. Not enforced by the app. */
    rules: Record<CombinedDefenseState, string>;
}

/**
 * Placeholder battle rules (plain strings; the app does not resolve combat).
 * Edit freely once the real mass-combat mechanics are settled.
 */
export const COMBINED_DEFENSES: Record<CombinedDefenseId, CombinedDefenseDef> = {
    BALLISTAE: {
        id: 'BALLISTAE',
        label: 'Cliffside Ballistae',
        power: 'BALLISTA_POWER',
        targeting: 'BALLISTA_LINK',
        legacyTier: 3,
        rules: {
            OFFLINE: 'Silent. The ballista crews have no power and no firing solutions.',
            TARGETING_ONLY:
                'Firing solutions are ready but the ballistae are unpowered. They cannot fire until the Sentinel feeds them.',
            BLIND_FIRE:
                'Acts on initiative 20. A volley is dropped on a spot the DM picks in the pass; roll a d6, and on 1-3 the bolts are wasted. On 4-6 creatures in a 20-ft radius make a DC 13 Dex save, taking 4d10 force (half on a save). Cannot tell friend from foe.',
            FULL: 'Acts on initiative 20. The DM picks a target point; every volley lands. Creatures in a 20-ft radius make a DC 15 Dex save, taking 6d10 force (half on a save). Friendlies are excluded.',
        },
    },
    COUNTER_BATTERY: {
        id: 'COUNTER_BATTERY',
        label: 'Arcane Counter-Battery',
        power: 'COUNTER_BATTERY_POWER',
        targeting: 'COUNTER_BATTERY',
        legacyTier: 4,
        rules: {
            OFFLINE: 'Silent. Twisted siege beasts and thaumaturges strike unopposed.',
            TARGETING_ONLY:
                'Target lock is held on the enemy siege line but the battery is unpowered. It cannot fire until the Sentinel feeds it.',
            BLIND_FIRE:
                'Acts on initiative 20. Strikes one random Twisted creature in the pass, with no say in which: 4d10 force, DC 13 Dex save for half. Often wasted on rank-and-file.',
            FULL: 'Acts on initiative 20. Strikes one siege beast or dark thaumaturge of the DM\'s choice: 8d10 force, DC 16 Dex save for half. A targeted caster also has disadvantage on its next concentration check.',
        },
    },
};

export const COMBINED_DEFENSE_IDS = Object.keys(COMBINED_DEFENSES) as CombinedDefenseId[];

export function combinedDefenseState(powered: boolean, targeted: boolean): CombinedDefenseState {
    if (powered) return targeted ? 'FULL' : 'BLIND_FIRE';
    return targeted ? 'TARGETING_ONLY' : 'OFFLINE';
}

export const SENTINEL_OUTPUT_IDS = Object.keys(SENTINEL_OUTPUTS) as SentinelOutputId[];

export interface DefenseDeploymentState {
    wardenGateDropped: boolean;
    wardenGateOutcome: string | null;
    /** Eastern Monolith is down (standard closure; can be retracted unless permanent). */
    sentinelSealed: boolean;
    /** Eastern Monolith was slammed shut by the Emergency Interlock and is jammed permanently. */
    emergencySealed: boolean;
    cataclysmTriggered: boolean;
}

export function typedEntries<T extends object>(obj: T): [keyof T, T[keyof T]][] {
    return Object.entries(obj) as [keyof T, T[keyof T]][];
}
