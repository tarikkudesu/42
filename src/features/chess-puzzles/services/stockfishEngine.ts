import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { getAppBridge, isElectronHost } from '../../../shared/services/bridge';
import type { StockfishDifficultyId, StockfishStyleId } from '../types';

export type ConcreteStyleId = Exclude<StockfishStyleId, 'varied'>;

export interface DifficultyConfig {
  id: StockfishDifficultyId;
  label: string;
  eloLabel: string;
  description: string;
  depth: number;
  movetimeMs: number;
  multiPv: number;
  maxCpDrop: number;
  temperature: number;
  limitStrength: boolean;
  uciElo?: number;
  skillLevel: number;
}

export const STOCKFISH_DIFFICULTIES: Record<StockfishDifficultyId, DifficultyConfig> = {
  novice: {
    id: 'novice',
    label: 'Novice',
    eloLabel: '~850',
    description: 'Relaxed play with occasional tactical oversights.',
    depth: 4,
    movetimeMs: 250,
    multiPv: 5,
    maxCpDrop: 240,
    temperature: 110,
    limitStrength: false,
    skillLevel: 1,
  },
  casual: {
    id: 'casual',
    label: 'Casual',
    eloLabel: '~1200',
    description: 'Natural club-beginner play with varied openings.',
    depth: 6,
    movetimeMs: 350,
    multiPv: 4,
    maxCpDrop: 120,
    temperature: 65,
    limitStrength: false,
    skillLevel: 5,
  },
  club: {
    id: 'club',
    label: 'Club',
    eloLabel: '~1500',
    description: 'Balanced intermediate play that punishes clear blunders.',
    depth: 8,
    movetimeMs: 450,
    multiPv: 4,
    maxCpDrop: 65,
    temperature: 38,
    limitStrength: true,
    uciElo: 1500,
    skillLevel: 10,
  },
  tactician: {
    id: 'tactician',
    label: 'Tactician',
    eloLabel: '~1850',
    description: 'Sharp tactical calculation with creative sidelines.',
    depth: 11,
    movetimeMs: 650,
    multiPv: 3,
    maxCpDrop: 38,
    temperature: 24,
    limitStrength: true,
    uciElo: 1850,
    skillLevel: 15,
  },
  master: {
    id: 'master',
    label: 'Master',
    eloLabel: '~2250',
    description: 'Strong master-level technique with human variety.',
    depth: 14,
    movetimeMs: 850,
    multiPv: 3,
    maxCpDrop: 24,
    temperature: 16,
    limitStrength: true,
    uciElo: 2250,
    skillLevel: 18,
  },
  grandmaster: {
    id: 'grandmaster',
    label: 'Grandmaster',
    eloLabel: 'Max',
    description: 'Full Stockfish 19 strength with opening repertoire variety.',
    depth: 16,
    movetimeMs: 1050,
    multiPv: 3,
    maxCpDrop: 14,
    temperature: 10,
    limitStrength: false,
    skillLevel: 20,
  },
};

export interface StyleMeta {
  id: StockfishStyleId;
  label: string;
  tagline: string;
}

export const STOCKFISH_STYLES: StyleMeta[] = [
  { id: 'varied', label: 'Varied (Surprise)', tagline: 'Rolls a fresh persona & opening repertoire every game' },
  { id: 'aggressive', label: 'Aggressive', tagline: 'Favors king attacks, forward thrusts, and sacrifices' },
  { id: 'positional', label: 'Positional', tagline: 'Values center harmony, piece placement, and structure' },
  { id: 'tactical', label: 'Tactical', tagline: 'Seeks double-edged complications and imbalances' },
  { id: 'defensive', label: 'Defensive', tagline: 'Fortifies king safety and trades down cleanly' },
];

export const CONCRETE_STYLE_LABELS: Record<ConcreteStyleId, string> = {
  aggressive: 'Aggressive Gambiteer',
  positional: 'Positional Strategist',
  tactical: 'Tactical Trickster',
  defensive: 'Solid Counter-Attacker',
};

export function rollConcreteStyle(): ConcreteStyleId {
  const styles: ConcreteStyleId[] = ['aggressive', 'positional', 'tactical', 'defensive'];
  return styles[Math.floor(Math.random() * styles.length)];
}

export interface EngineEval {
  /** Centipawns from White's perspective */
  cp: number | null;
  /** Mate in N moves from White's perspective (positive = White mates) */
  mate: number | null;
  depth: number;
  bestMoveUci: string;
}

export interface EngineSearchResult {
  move: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
    lan: string;
  };
  eval: EngineEval;
  chosenCandidateRank: number;
}

interface CandidateLine {
  multipv: number;
  depth: number;
  scoreCp: number;
  isMate: boolean;
  mateIn: number | null;
  moveUci: string;
}

let cachedStockfishAssets: { scriptText: string; wasmBytes: Uint8Array } | null = null;

function getStockfishWorkerUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const jsUrl = new URL(`${normalizedBase}stockfish/stockfish-19-lite-single.js`, window.location.href).href;
  const wasmUrl = new URL(`${normalizedBase}stockfish/stockfish-19-lite-single.wasm`, window.location.href).href;
  return `${jsUrl}#${encodeURIComponent(wasmUrl)}`;
}

function createWorkerFromAssets(assets: {
  scriptText: string;
  wasmBytes: Uint8Array;
}): { worker: Worker; blobUrl: string; wasmCopy: Uint8Array } {
  const bootstrap = `
(() => {
  const origFetch = typeof self.fetch === 'function' ? self.fetch.bind(self) : null;
  let resolveWasm;
  const wasmPromise = new Promise((resolve) => {
    resolveWasm = resolve;
  });
  function onInit(ev) {
    if (ev && ev.data && ev.data.__stockfishWasmBytes) {
      self.removeEventListener('message', onInit);
      if (typeof ev.stopImmediatePropagation === 'function') {
        ev.stopImmediatePropagation();
      }
      resolveWasm(ev.data.__stockfishWasmBytes);
    }
  }
  self.addEventListener('message', onInit);
  self.fetch = function(input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('.wasm')) {
      return wasmPromise.then(
        (bytes) =>
          new Response(bytes, {
            status: 200,
            statusText: 'OK',
            headers: { 'Content-Type': 'application/wasm' },
          }),
      );
    }
    if (origFetch) return origFetch(input, init);
    return Promise.reject(new Error('Fetch unavailable: ' + url));
  };
})();
`;
  const blob = new Blob([bootstrap, '\n;\n', assets.scriptText], {
    type: 'application/javascript',
  });
  const blobUrl = URL.createObjectURL(blob);
  const worker = new Worker(`${blobUrl}#stockfish.wasm`);
  const wasmCopy = new Uint8Array(assets.wasmBytes);
  return { worker, blobUrl, wasmCopy };
}

function squareCoords(sq: Square): { file: number; rank: number } {
  return {
    file: sq.charCodeAt(0) - 97,
    rank: Number(sq[1]) - 1,
  };
}

function materialBalance(chess: Chess, color: Color): number {
  const values: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let total = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const v = values[cell.type];
      total += cell.color === color ? v : -v;
    }
  }
  return total;
}

function scoreMoveForStyle(
  chessBefore: Chess,
  uciMove: string,
  style: ConcreteStyleId,
  ply: number,
): number {
  const from = uciMove.slice(0, 2) as Square;
  const to = uciMove.slice(2, 4) as Square;
  const promotion = (uciMove.slice(4, 5) || undefined) as PieceSymbol | undefined;

  const clone = new Chess(chessBefore.fen());
  let move: Move;
  try {
    move = clone.move({ from, to, promotion });
  } catch {
    return 0;
  }

  const moverColor = move.color;
  const enemyColor: Color = moverColor === 'w' ? 'b' : 'w';
  const enemyKingSquares = clone.findPiece({ type: 'k', color: enemyColor });
  const enemyKing = enemyKingSquares[0] ? squareCoords(enemyKingSquares[0]) : { file: 4, rank: enemyColor === 'b' ? 7 : 0 };

  const fromC = squareCoords(move.from);
  const toC = squareCoords(move.to);
  const forwardDelta = moverColor === 'w' ? toC.rank - fromC.rank : fromC.rank - toC.rank;
  const distToEnemyKingBefore = Math.hypot(fromC.file - enemyKing.file, fromC.rank - enemyKing.rank);
  const distToEnemyKingAfter = Math.hypot(toC.file - enemyKing.file, toC.rank - enemyKing.rank);
  const closerToEnemyKing = distToEnemyKingBefore - distToEnemyKingAfter;

  const isCheck = clone.isCheck();
  const isCapture = Boolean(move.captured);
  const isCastle = move.isKingsideCastle() || move.isQueensideCastle();
  const isCenterTarget =
    (toC.file === 3 || toC.file === 4) && (toC.rank === 3 || toC.rank === 4);
  const isExtendedCenter =
    toC.file >= 2 && toC.file <= 5 && toC.rank >= 2 && toC.rank <= 5;
  const matLead = materialBalance(chessBefore, moverColor);

  let bonus = 0;

  if (style === 'aggressive') {
    if (isCheck) bonus += 26;
    if (isCapture) bonus += 16;
    if (forwardDelta > 0) bonus += forwardDelta * 7;
    if (closerToEnemyKing > 0) bonus += closerToEnemyKing * 10;
    if (move.piece === 'p' && (toC.file >= 5 || toC.file <= 2) && forwardDelta > 0) {
      bonus += 12; // Wing pawn storms
    }
    if (ply < 8 && (move.san === 'e4' || move.san === 'c5' || move.san === 'd4' || move.san === 'f4' || move.san === 'Nf6')) {
      bonus += 14;
    }
  } else if (style === 'positional') {
    if (isCastle) bonus += 28;
    if (isCenterTarget) bonus += 20;
    else if (isExtendedCenter) bonus += 10;
    if ((move.piece === 'n' || move.piece === 'b') && ply < 16 && forwardDelta > 0) {
      bonus += 14;
    }
    if (move.piece === 'p' && (toC.file === 0 || toC.file === 7) && ply < 16) {
      bonus -= 10;
    }
    if (ply < 8 && (move.san === 'd4' || move.san === 'c4' || move.san === 'Nf3' || move.san === 'e6' || move.san === 'c6')) {
      bonus += 12;
    }
  } else if (style === 'tactical') {
    if (isCheck) bonus += 22;
    if (isCapture) bonus += 18;
    if (move.piece === 'n' && isExtendedCenter) bonus += 16;
    if (move.piece === 'q' && forwardDelta > 0 && ply >= 8) bonus += 10;
    if (move.piece === 'p' && (toC.file === 2 || toC.file === 5 || toC.file === 4) && forwardDelta > 0) {
      bonus += 11;
    }
    // Slight preference for non-obvious creative candidate moves
    bonus += (Math.random() - 0.35) * 14;
  } else if (style === 'defensive') {
    if (isCastle) bonus += 32;
    if (isCapture && matLead > 0) bonus += 22; // Trade down when ahead
    if (move.piece === 'p' && !isCapture && toC.rank <= 3 && moverColor === 'w') bonus += 8;
    if (move.piece === 'p' && !isCapture && toC.rank >= 4 && moverColor === 'b') bonus += 8;
    if (forwardDelta <= 0 && !isCheck && move.piece !== 'k') bonus += 7;
    if (ply < 8 && (move.san === 'e6' || move.san === 'c6' || move.san === 'e5' || move.san === 'd5' || move.san === 'Be7')) {
      bonus += 14;
    }
  }

  return bonus;
}

export class StockfishEngineClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private activeListener: ((line: string) => void) | null = null;
  private queue: Promise<void> = Promise.resolve();

  private blobUrl: string | null = null;

  private cleanupWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }
    this.readyPromise = null;
    this.activeListener = null;
  }

  private initWorker(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      let worker: Worker;
      let pendingWasmCopy: Uint8Array | null = null;
      let blobUrl: string | null = null;

      if (isElectronHost() || window.location.protocol === 'file:') {
        if (!cachedStockfishAssets) {
          cachedStockfishAssets = await getAppBridge().getStockfishAssets();
        }
        const created = createWorkerFromAssets(cachedStockfishAssets);
        worker = created.worker;
        blobUrl = created.blobUrl;
        pendingWasmCopy = created.wasmCopy;
        this.blobUrl = blobUrl;
      } else {
        worker = new Worker(getStockfishWorkerUrl());
      }

      this.worker = worker;

      await new Promise<void>((resolve, reject) => {
        let uciOk = false;
        let settled = false;

        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          this.cleanupWorker();
          reject(err);
        };

        const timeout = window.setTimeout(() => {
          fail(new Error('Stockfish engine timed out during initialization.'));
        }, 12_000);

        worker.onmessage = (event: MessageEvent<string>) => {
          const line = typeof event.data === 'string' ? event.data : String(event.data ?? '');
          if (!uciOk && line === 'uciok') {
            uciOk = true;
            worker.postMessage('setoption name UCI_ShowWDL value true');
            worker.postMessage('isready');
            return;
          }
          if (uciOk && line === 'readyok') {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            if (blobUrl) {
              URL.revokeObjectURL(blobUrl);
              if (this.blobUrl === blobUrl) this.blobUrl = null;
            }
            worker.onmessage = (ev: MessageEvent<string>) => {
              const msg = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
              this.activeListener?.(msg);
            };
            resolve();
          }
        };

        worker.onerror = (err) => {
          fail(new Error(err.message || 'Stockfish worker failed to load.'));
        };

        if (pendingWasmCopy) {
          worker.postMessage(
            { __stockfishWasmBytes: pendingWasmCopy },
            [pendingWasmCopy.buffer],
          );
        }
        worker.postMessage('uci');
      });
    })().catch((err) => {
      this.cleanupWorker();
      throw err instanceof Error ? err : new Error('Failed to start Stockfish worker.');
    });

    return this.readyPromise;
  }

  public terminate(): void {
    this.cleanupWorker();
  }

  public stopSearch(): void {
    if (this.worker) {
      this.worker.postMessage('stop');
    }
  }

  public async newGame(): Promise<void> {
    await this.initWorker();
    this.worker?.postMessage('ucinewgame');
    this.worker?.postMessage('setoption name Clear Hash');
  }

  private runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  public chooseMove(params: {
    fen: string;
    difficulty: StockfishDifficultyId;
    style: ConcreteStyleId;
    ply: number;
  }): Promise<EngineSearchResult> {
    return this.runSerialized(async () => {
      await this.initWorker();
      const worker = this.worker;
      if (!worker) throw new Error('Stockfish worker is unavailable.');

      const config = STOCKFISH_DIFFICULTIES[params.difficulty];
      const chess = new Chess(params.fen);
      const turn = chess.turn();

      // Opening variety expands slightly for the first 8 plies so games don't repeat identically
      const isOpening = params.ply < 8;
      const effectiveMultiPv = isOpening ? Math.max(config.multiPv, 4) : config.multiPv;

      const candidatesByDepth = new Map<number, Map<number, CandidateLine>>();
      let maxSeenDepth = 0;

      return new Promise<EngineSearchResult>((resolve, reject) => {
        const safetyTimeout = window.setTimeout(() => {
          this.activeListener = null;
          worker.postMessage('stop');
          reject(new Error('Stockfish search timed out.'));
        }, Math.max(8000, config.movetimeMs + 6000));

        this.activeListener = (line: string) => {
          if (line.startsWith('info ')) {
            const depthMatch = line.match(/\bdepth (\d+)/);
            const multipvMatch = line.match(/\bmultipv (\d+)/);
            const cpMatch = line.match(/\bscore cp (-?\d+)/);
            const mateMatch = line.match(/\bscore mate (-?\d+)/);
            const pvMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);

            if (depthMatch && pvMatch && (cpMatch || mateMatch)) {
              const depth = Number(depthMatch[1]);
              const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
              const isMate = Boolean(mateMatch);
              const mateIn = mateMatch ? Number(mateMatch[1]) : null;
              const scoreCp = isMate
                ? (mateIn! > 0 ? 30000 - mateIn! * 100 : -30000 - mateIn! * 100)
                : Number(cpMatch![1]);

              if (!candidatesByDepth.has(depth)) {
                candidatesByDepth.set(depth, new Map());
              }
              candidatesByDepth.get(depth)!.set(multipv, {
                multipv,
                depth,
                scoreCp,
                isMate,
                mateIn,
                moveUci: pvMatch[1],
              });
              if (depth > maxSeenDepth) maxSeenDepth = depth;
            }
            return;
          }

          if (line.startsWith('bestmove ')) {
            window.clearTimeout(safetyTimeout);
            this.activeListener = null;
            const bestToken = line.split(/\s+/)[1];

            // Collect highest depth candidates that have multipv 1
            let selectedMap: Map<number, CandidateLine> | undefined;
            for (let d = maxSeenDepth; d >= 1; d--) {
              const m = candidatesByDepth.get(d);
              if (m && m.has(1)) {
                selectedMap = m;
                break;
              }
            }

            const lines = selectedMap
              ? Array.from(selectedMap.values()).sort((a, b) => a.multipv - b.multipv)
              : [];

            const topLine = lines[0];
            let chosenUci = bestToken;
            let chosenRank = 1;

            if (lines.length > 1 && topLine) {
              // Don't deviate from forced mate!
              if (topLine.isMate && (topLine.mateIn ?? 0) > 0 && (topLine.mateIn ?? 99) <= 4) {
                chosenUci = topLine.moveUci;
              } else {
                const openingTolerance = isOpening ? Math.max(config.maxCpDrop, 38) : config.maxCpDrop;
                const eligible = lines.filter(
                  (c) => !c.isMate && topLine.scoreCp - c.scoreCp <= openingTolerance,
                );

                if (eligible.length > 0) {
                  const temp = isOpening ? Math.max(config.temperature, 32) : config.temperature;
                  const scored = eligible.map((c) => {
                    const styleBonus = scoreMoveForStyle(chess, c.moveUci, params.style, params.ply);
                    const adjustedCp = c.scoreCp + styleBonus;
                    return { line: c, adjustedCp };
                  });

                  const maxAdj = Math.max(...scored.map((s) => s.adjustedCp));
                  const weights = scored.map((s) => Math.exp((s.adjustedCp - maxAdj) / Math.max(8, temp)));
                  const totalWeight = weights.reduce((a, b) => a + b, 0);

                  let roll = Math.random() * totalWeight;
                  let pick = scored[0].line;
                  for (let i = 0; i < scored.length; i++) {
                    roll -= weights[i];
                    if (roll <= 0) {
                      pick = scored[i].line;
                      break;
                    }
                  }
                  chosenUci = pick.moveUci;
                  chosenRank = pick.multipv;
                }
              }
            }

            // Fallback safety if engine returned (none)
            if (!chosenUci || chosenUci === '(none)') {
              const legal = chess.moves({ verbose: true });
              if (legal.length === 0) {
                reject(new Error('No legal moves available.'));
                return;
              }
              const fallback = legal[0];
              chosenUci = `${fallback.from}${fallback.to}${fallback.promotion ?? ''}`;
            }

            const from = chosenUci.slice(0, 2) as Square;
            const to = chosenUci.slice(2, 4) as Square;
            const promotion = (chosenUci.slice(4, 5) || undefined) as PieceSymbol | undefined;

            // Normalize evaluation to White's perspective
            const evalSource = topLine;
            const sign = turn === 'w' ? 1 : -1;
            const evalCp =
              evalSource && !evalSource.isMate ? evalSource.scoreCp * sign : null;
            const evalMate =
              evalSource && evalSource.isMate && evalSource.mateIn !== null
                ? evalSource.mateIn * sign
                : null;

            resolve({
              move: { from, to, promotion, lan: chosenUci },
              eval: {
                cp: evalCp,
                mate: evalMate,
                depth: evalSource?.depth ?? config.depth,
                bestMoveUci: topLine?.moveUci ?? chosenUci,
              },
              chosenCandidateRank: chosenRank,
            });
          }
        };

        // Configure UCI options for this difficulty & MultiPV
        worker.postMessage(`setoption name MultiPV value ${effectiveMultiPv}`);
        if (config.limitStrength && config.uciElo) {
          worker.postMessage('setoption name UCI_LimitStrength value true');
          worker.postMessage(`setoption name UCI_Elo value ${config.uciElo}`);
        } else {
          worker.postMessage('setoption name UCI_LimitStrength value false');
          worker.postMessage(`setoption name Skill Level value ${config.skillLevel}`);
        }
        worker.postMessage(`position fen ${params.fen}`);
        worker.postMessage(`go depth ${config.depth} movetime ${config.movetimeMs}`);
      });
    });
  }

  public analyzePosition(fen: string, depth = 12): Promise<EngineEval> {
    return this.runSerialized(async () => {
      await this.initWorker();
      const worker = this.worker;
      if (!worker) throw new Error('Stockfish worker is unavailable.');

      const turn = new Chess(fen).turn();
      let latestEval: EngineEval = { cp: 0, mate: null, depth: 0, bestMoveUci: '' };

      return new Promise<EngineEval>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          this.activeListener = null;
          worker.postMessage('stop');
          resolve(latestEval);
        }, 6000);

        this.activeListener = (line: string) => {
          if (line.startsWith('info ')) {
            const depthMatch = line.match(/\bdepth (\d+)/);
            const multipvMatch = line.match(/\bmultipv (\d+)/);
            const cpMatch = line.match(/\bscore cp (-?\d+)/);
            const mateMatch = line.match(/\bscore mate (-?\d+)/);
            const pvMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);

            const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
            if (multipv === 1 && depthMatch && (cpMatch || mateMatch)) {
              const sign = turn === 'w' ? 1 : -1;
              latestEval = {
                cp: cpMatch ? Number(cpMatch[1]) * sign : null,
                mate: mateMatch ? Number(mateMatch[1]) * sign : null,
                depth: Number(depthMatch[1]),
                bestMoveUci: pvMatch ? pvMatch[1] : latestEval.bestMoveUci,
              };
            }
            return;
          }

          if (line.startsWith('bestmove ')) {
            window.clearTimeout(timeout);
            this.activeListener = null;
            const bestToken = line.split(/\s+/)[1] || '';
            if (bestToken && bestToken !== '(none)') {
              latestEval = { ...latestEval, bestMoveUci: bestToken };
            }
            resolve(latestEval);
          }
        };

        worker.postMessage('setoption name MultiPV value 1');
        worker.postMessage('setoption name UCI_LimitStrength value false');
        worker.postMessage('setoption name Skill Level value 20');
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${depth} movetime 450`);
      });
    });
  }
}
