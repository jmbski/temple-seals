import {
    Component,
    computed,
    effect,
    inject,
    signal,
    untracked,
} from '@angular/core';
import { DEFAULT_SENTINEL_CELLS, SENTINEL_GRID_SIZE } from '@app/consts';
import {
    ConduitConnections,
    SENTINEL_LIMITS,
    SENTINEL_OUTPUTS,
    SentinelCell,
    SentinelCellDef,
    SentinelOutputId,
} from '@app/models';
import { SoundService, TempleSyncService } from '@app/services';

function makeConns(directions: string): ConduitConnections {
    const normalized = directions.toLowerCase();
    return {
        north: normalized.includes('n'),
        east: normalized.includes('e'),
        south: normalized.includes('s'),
        west: normalized.includes('w'),
    };
}
import { Button } from '@openng/optimus-ui/button';

@Component({
    selector: 'app-sentinel',
    standalone: true,
    imports: [Button],
    templateUrl: './sentinel.html',
    styleUrls: ['./sentinel.css'],
})
export class SentinelComponent {

    readonly sound = inject(SoundService);
    readonly sync = inject(TempleSyncService);

    readonly GRID_SIZE = SENTINEL_GRID_SIZE;
    readonly OUTPUTS = SENTINEL_OUTPUTS;
    readonly MAX_POWERED_CONDUITS = SENTINEL_LIMITS.maxPoweredConduits;

    grid = signal<SentinelCell[][]>(this.getBaseGrid());
    selectedBlock = signal<{ row: number; col: number } | null>(null);

    energizedSummary = computed(() => {
        const tiles = this.grid().flat();
        const outputs = tiles.filter((tile) => tile.kind === 'RAM_OUTPUT');
        const shunts = tiles.filter((tile) => tile.kind === 'SHUNT_PLATE');
        const activeOutputs = outputs.filter((tile) => tile.powered);

        return {
            outputsPowered: activeOutputs.length,
            outputsTotal: outputs.length,
            activeOutputIds: activeOutputs
                .map((tile) => tile.outputId)
                .filter((id): id is SentinelOutputId => Boolean(id)),
            shuntsGrounded: shunts.filter((tile) => tile.powered && tile.hasGuardian).length,
            shuntsTotal: shunts.length,
        };
    });

    conduitsPowered = computed(
        () => this.grid().flat().filter((t) => t.kind === 'CONDUIT_BLOCK' && t.powered).length,
    );

    constructor() {
        effect(() => {
            const remoteGrid = this.sync.state().sentinelGrid;
            untracked(() => {
                if (remoteGrid) {
                    this.grid.set(this.cloneGrid(remoteGrid));
                    this.evaluateCircuit(false);
                }
                else {
                    // Server has no grid (first boot or hard reset): seed it with the default board
                    this.seedDefaultBoard();
                }
            });
        });
    }

    /** DM-only: restore the Sentinel board to its starting layout (other puzzles are untouched). */
    reset(): void {
        if (!this.sync.isDm()) return;
        this.buildInitialBoard();
        this.selectedBlock.set(null);
        this.evaluateCircuit(true);
    }

    private seedDefaultBoard(): void {
        this.buildInitialBoard();
        this.evaluateCircuit(false);
        this.sync.initSentinelIfEmpty(this.grid());
    }

    private getBaseGrid(): SentinelCell[][] {
        return Array.from({ length: this.GRID_SIZE }, (_, row) =>
            Array.from({ length: this.GRID_SIZE }, (_, col) => new SentinelCell({ row, col })),
        );
    }

    private cloneGrid(grid?: SentinelCell[][]): SentinelCell[][] {
        const source = grid ?? this.grid();
        return source.map((rows) =>
            rows.map((cell) =>
                cell instanceof SentinelCell ? cell.copyWith({}) : new SentinelCell(cell),
            ),
        );
    }

    private buildInitialBoard(cells: readonly SentinelCellDef[] = DEFAULT_SENTINEL_CELLS): void {
        const board = this.getBaseGrid();
        for (const def of cells) {
            board[def.row][def.col] = new SentinelCell({
                row: def.row,
                col: def.col,
                kind: def.kind,
                connections: makeConns(def.connections),
                outputId: def.outputId,
                ...(def.kind === 'SOURCE' ? { powered: true, distanceFromSource: 0 } : {}),
            });
        }
        this.grid.set(board);
    }

    isSelected(row: number, col: number): boolean {
        const sel = this.selectedBlock();
        return sel !== null && sel.row === row && sel.col === col;
    }

    isSlideTarget(row: number, col: number): boolean {
        const sel = this.selectedBlock();
        if (!sel) return false;
        const tile = this.grid()[row]?.[col];
        if (!tile || tile.kind !== 'TRACK_EMPTY') return false;
        return Math.abs(sel.row - row) + Math.abs(sel.col - col) === 1;
    }

    onTileContextMenu(cell: SentinelCell, event: MouseEvent): void {
        event.preventDefault();
        const direction: 1 | -1 = event.ctrlKey || event.metaKey ? -1 : 1;
        this.rotateTile(cell.row, cell.col, direction);
    }

    rotateTile(row: number, col: number, direction: 1 | -1 = 1): void {
        const board = this.cloneGrid();
        const tile = board[row][col];
        if (tile.kind !== 'CONDUIT_BLOCK') return;
        if (!this.sync.tryConsumeAction()) return;

        tile.rotation = (tile.rotation + direction + 4) % 4;
        tile.visualRotationDeg += direction * 90;

        this.sound.play('blockRotate', 0.7);
        this.grid.set(board);
        this.evaluateCircuit(true);
    }

    onTileClick(row: number, col: number): void {
        const current = this.cloneGrid();
        const cell = current[row][col];

        // 1. Toggle a Guardian standing on a Grounding Shunt Plate
        if (cell.kind === 'SHUNT_PLATE') {
            if (!this.sync.tryConsumeAction()) return;
            cell.hasGuardian = !cell.hasGuardian;
            this.sound.play(cell.hasGuardian ? 'shuntEngage' : 'shuntRelease', 0.75);
            this.selectedBlock.set(null);
            this.grid.set(current);
            this.evaluateCircuit(true);
            return;
        }

        // 2. If a Conduit Block was already selected, slide into clicked adjacent TRACK_EMPTY
        const activeSelection = this.selectedBlock();
        if (activeSelection && cell.kind === 'TRACK_EMPTY') {
            const manhattan =
                Math.abs(activeSelection.row - row) + Math.abs(activeSelection.col - col);
            if (manhattan === 1) {
                if (!this.sync.tryConsumeAction()) return;
                this.swapTiles(current, activeSelection.row, activeSelection.col, row, col);
                this.sound.play('stoneSlide', 0.8);
                this.selectedBlock.set(null);
                this.grid.set(current);
                this.evaluateCircuit(true);
                return;
            }
        }

        // 3. Clicking a Conduit Block: auto-slide if 1 adjacent empty track, else toggle selection
        if (cell.kind === 'CONDUIT_BLOCK') {
            const adjacentEmpty = this.findAdjacentEmptyTracks(current, row, col);
            if (adjacentEmpty.length === 1) {
                if (!this.sync.tryConsumeAction()) return;
                const target = adjacentEmpty[0];
                this.swapTiles(current, row, col, target.row, target.col);
                this.sound.play('stoneSlide', 0.8);
                this.selectedBlock.set(null);
                this.grid.set(current);
                this.evaluateCircuit(true);
            }
            else if (adjacentEmpty.length > 1) {
                if (this.isSelected(row, col)) {
                    this.selectedBlock.set(null);
                }
                else {
                    this.selectedBlock.set({ row, col });
                    this.sound.play('blockSelect', 0.6);
                }
            }
        }
    }

    private findAdjacentEmptyTracks(
        board: SentinelCell[][],
        row: number,
        col: number,
    ): { row: number; col: number }[] {
        const offsets = [
            { dRow: -1, dCol: 0 },
            { dRow: 1, dCol: 0 },
            { dRow: 0, dCol: -1 },
            { dRow: 0, dCol: 1 },
        ];
        const matches: { row: number; col: number }[] = [];

        for (const offset of offsets) {
            const nextRow = row + offset.dRow;
            const nextCol = col + offset.dCol;
            if (
                nextRow >= 0 &&
        nextRow < this.GRID_SIZE &&
        nextCol >= 0 &&
        nextCol < this.GRID_SIZE &&
        board[nextRow][nextCol].kind === 'TRACK_EMPTY'
            ) {
                matches.push({ row: nextRow, col: nextCol });
            }
        }
        return matches;
    }

    public swapTiles(
        board: SentinelCell[][],
        rowA: number,
        colA: number,
        rowB: number,
        colB: number,
    ): void {
        const tileA = board[rowA][colA];
        const tileB = board[rowB][colB];
        board[rowA][colA] = tileB.copyWith({ row: rowA, col: colA });
        board[rowB][colB] = tileA.copyWith({ row: rowB, col: colB });
    }

    public evaluateCircuit(broadcast: boolean): void {
        const board = this.cloneGrid();

        // Remember the previous energize order, then wipe power state
        const previousOrder = new Map<string, number>();
        for (const tile of board.flat()) {
            if (tile.powered && tile.powerOrder != null) {
                previousOrder.set(`${tile.row},${tile.col}`, tile.powerOrder);
            }
            tile.powered = tile.kind === 'SOURCE';
            tile.distanceFromSource = tile.kind === 'SOURCE' ? 0 : null;
            tile.powerOrder = null;
        }

        const directions: {
            dRow: number;
            dCol: number;
            fromSide: keyof ConduitConnections;
            toSide: keyof ConduitConnections;
        }[] = [
            { dRow: -1, dCol: 0, fromSide: 'north', toSide: 'south' },
            { dRow: 1, dCol: 0, fromSide: 'south', toSide: 'north' },
            { dRow: 0, dCol: -1, fromSide: 'west', toSide: 'east' },
            { dRow: 0, dCol: 1, fromSide: 'east', toSide: 'west' },
        ];

        // Frontier of unpowered tiles that touch a powered tile via a matching link.
        // Previously-powered tiles win (lowest old order first); new ones follow in discovery order.
        type Candidate = { tile: SentinelCell; dist: number; seq: number; prior: number };
        const frontier = new Map<string, Candidate>();
        let seq = 0;
        let nextOrder = 0;
        let conduitsUsed = 0;

        const expandFrom = (tile: SentinelCell, dist: number): void => {
            // A Shunt Plate only conducts power onward if a Guardian is standing on it
            if (tile.kind === 'SHUNT_PLATE' && !tile.hasGuardian) return;

            for (const dir of directions) {
                const nextRow = tile.row + dir.dRow;
                const nextCol = tile.col + dir.dCol;
                if (
                    nextRow < 0 ||
                    nextRow >= this.GRID_SIZE ||
                    nextCol < 0 ||
                    nextCol >= this.GRID_SIZE
                ) {
                    continue;
                }

                const neighbor = board[nextRow][nextCol];
                const key = `${nextRow},${nextCol}`;
                if (neighbor.powered || neighbor.kind === 'TRACK_EMPTY' || frontier.has(key)) {
                    continue;
                }

                const linked =
                    tile.getEffectiveConnections()[dir.fromSide] &&
                    neighbor.getEffectiveConnections()[dir.toSide];
                if (linked) {
                    frontier.set(key, {
                        tile: neighbor,
                        dist: dist + 1,
                        seq: seq++,
                        prior: previousOrder.get(key) ?? Infinity,
                    });
                }
            }
        };

        const source = board.flat().find((tile) => tile.kind === 'SOURCE');
        if (source) {
            source.powerOrder = nextOrder++;
            expandFrom(source, 0);
        }

        while (frontier.size > 0) {
            // Once the conduit budget is spent, only free tiles (outputs/shunts) may still light
            const affordable = [...frontier.entries()].filter(
                ([, c]) =>
                    c.tile.kind !== 'CONDUIT_BLOCK' || conduitsUsed < this.MAX_POWERED_CONDUITS,
            );
            if (affordable.length === 0) break;

            const [key, pick] = affordable.reduce((best, entry) => {
                const a = entry[1];
                const b = best[1];
                return a.prior < b.prior || (a.prior === b.prior && a.seq < b.seq) ? entry : best;
            });
            frontier.delete(key);

            pick.tile.powered = true;
            pick.tile.distanceFromSource = pick.dist;
            pick.tile.powerOrder = nextOrder++;
            if (pick.tile.kind === 'CONDUIT_BLOCK') conduitsUsed++;

            expandFrom(pick.tile, pick.dist);
        }

        this.grid.set(board);

        if (broadcast) {
            this.sync.syncSentinel(board);
        }
    }
}
