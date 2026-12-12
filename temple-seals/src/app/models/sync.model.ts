import {
    GridCell,
    RingState,
    SentinelCell,
    PowerDiversionState,
    DefenseDeploymentState,
} from './puzzle.model';

export interface TempleSyncState {
    watcherGrid: GridCell[][] | null;
    wardenRings: RingState;
    sentinelGrid: SentinelCell[][] | null;
    actionsPerTurn: number;
    playerActions: Record<string, number>;
    turnNumber: number;
    powerDiverted: PowerDiversionState;
    defenses: DefenseDeploymentState;
}

export interface ServerEnvelope {
    type: 'FULL_STATE' | 'ACTION_DENIED' | 'TURN_ADVANCED';
    state?: TempleSyncState;
    reason?: string;
    /** TURN_ADVANCED: the new turn number. */
    turn?: number;
}
