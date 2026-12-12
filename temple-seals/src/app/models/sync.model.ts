import {
    GridCell,
    RingState,
    SentinelCell,
    DefenseDeploymentState,
} from './puzzle.model';

export interface TempleSyncState {
    watcherGrid: GridCell[][] | null;
    /** True while a beam strikes an unstable resonance crystal (all Watcher receptors offline). */
    arrayOverloaded: boolean;
    wardenRings: RingState;
    sentinelGrid: SentinelCell[][] | null;
    actionsPerTurn: number;
    playerActions: Record<string, number>;
    turnNumber: number;
    defenses: DefenseDeploymentState;
}

export interface ServerEnvelope {
    type: 'FULL_STATE' | 'ACTION_DENIED' | 'TURN_ADVANCED';
    state?: TempleSyncState;
    reason?: string;
    /** TURN_ADVANCED: the new turn number. */
    turn?: number;
}
