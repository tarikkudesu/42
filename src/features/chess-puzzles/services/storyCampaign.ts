import { Chess } from 'chess.js';
import type { ChessDeckStorage, ChessPuzzle, ChessPuzzleMove } from '../types';

interface BuiltinPuzzleSeed {
  id: string;
  rating: string;
  theme: string;
  fen: string;
  setupMove?: string;
  solution: string[];
}

const BUILTIN_PUZZLE_SEEDS: BuiltinPuzzleSeed[] = [
  // Foundational Tactics (1 - 8)
  {
    id: 'story-act1-01',
    rating: '880',
    theme: 'Back Rank Mate',
    fen: '6k1/p3pppp/8/8/8/B7/5PPP/3R2K1 b - - 0 28',
    setupMove: 'a6',
    solution: ['Rd8#'],
  },
  {
    id: 'story-act1-02',
    rating: '940',
    theme: 'Knight Fork',
    fen: '8/2q1k3/8/8/8/2N5/8/4K3 w - - 0 35',
    solution: ['Nd5+', 'Kd7', 'Nxc7'],
  },
  {
    id: 'story-act1-03',
    rating: '990',
    theme: 'Back Rank Mate',
    fen: '3r2k1/4pppp/8/8/8/8/5PPP/2RR2K1 b - - 0 30',
    setupMove: 'Kf8',
    solution: ['Rxd8#'],
  },
  {
    id: 'story-act1-04',
    rating: '1050',
    theme: 'Knight Fork',
    fen: '4k3/8/8/8/3q4/8/2N5/4K3 w - - 0 35',
    solution: ['Nxd4'],
  },
  {
    id: 'story-act1-05',
    rating: '1100',
    theme: 'Mate in 1',
    fen: '6k1/5ppp/8/8/6Q1/8/5PPP/6K1 w - - 0 32',
    solution: ['Qc8#'],
  },
  {
    id: 'story-act1-06',
    rating: '1140',
    theme: 'Back Rank Mate',
    fen: '4r1k1/5ppp/8/8/3B4/8/5PPP/2R3K1 b - - 0 28',
    setupMove: 'Re4',
    solution: ['Rc8+', 'Re8', 'Rxe8#'],
  },
  {
    id: 'story-act1-07',
    rating: '1190',
    theme: 'Back Rank Deflection',
    fen: '3r2k1/p4ppp/1p6/8/8/1P3Q2/P4PPP/3R2K1 b - - 0 26',
    setupMove: 'Rd2',
    solution: ['Qa8+', 'Rd8', 'Qxd8#'],
  },
  {
    id: 'story-act1-08',
    rating: '1240',
    theme: 'Mate in 2',
    fen: '5rk1/5ppp/8/8/8/8/4QPPP/4R1K1 b - - 0 28',
    setupMove: 'Rb8',
    solution: ['Qe8', 'Rxe8', 'Rxe8#'],
  },

  // Intermediate Combinations (9 - 16)
  {
    id: 'story-act2-01',
    rating: '1320',
    theme: 'Smothered Mate',
    fen: '6rk/6pp/7N/8/8/8/5Q2/6K1 w - - 0 30',
    solution: ['Nf7#'],
  },
  {
    id: 'story-act2-02',
    rating: '1400',
    theme: 'Smothered Mate',
    fen: 'r4rk1/ppp2ppp/8/4N3/2Q5/8/PPP2PPP/R5K1 b - - 0 16',
    setupMove: 'Kh8',
    solution: ['Nxf7+', 'Kg8', 'Nh6+', 'Kh8', 'Qg8+', 'Rxg8', 'Nf7#'],
  },
  {
    id: 'story-act2-03',
    rating: '1440',
    theme: 'Arabian Mate',
    fen: '7k/5Rpp/6N1/8/8/8/6PP/6K1 w - - 0 32',
    solution: ['Rf8#'],
  },
  {
    id: 'story-act2-04',
    rating: '1480',
    theme: 'Queen & Bishop Mate',
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solution: ['Qxf7#'],
  },
  {
    id: 'story-act2-05',
    rating: '1530',
    theme: 'Opera Mate',
    fen: '4k3/3p1p2/8/3B4/8/8/5R2/3R2K1 w - - 0 34',
    solution: ['Bxf7+', 'Ke7', 'Re1+'],
  },
  {
    id: 'story-act2-06',
    rating: '1580',
    theme: 'Greek Gift',
    fen: 'r1bq1rk1/pppn1ppp/4pn2/3p4/1bPP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 4 7',
    solution: ['Bxh7+', 'Kxh7', 'Ng5+', 'Kg8', 'Qh5'],
  },
  {
    id: 'story-act2-07',
    rating: '1620',
    theme: 'Skewer & Pin',
    fen: '3r2k1/5ppp/8/8/8/4B3/4QPPP/6K1 b - - 0 29',
    setupMove: 'Rd1+',
    solution: ['Qxd1'],
  },
  {
    id: 'story-act2-08',
    rating: '1660',
    theme: 'Double Rook Mate',
    fen: '6k1/5pp1/7p/8/8/5R2/5PPP/3R2K1 b - - 0 33',
    setupMove: 'Kh7',
    solution: ['Rd8', 'Kg6', 'Rg3+', 'Kh7', 'Rd7'],
  },

  // Advanced Combinations (17 - 24)
  {
    id: 'story-act3-01',
    rating: '1740',
    theme: 'Epaulette Mate',
    fen: '3rkr2/8/4Q3/8/8/8/8/6K1 w - - 0 40',
    solution: ['Qg6+', 'Rf7', 'Qg8+', 'Rf8', 'Qe6#'],
  },
  {
    id: 'story-act3-02',
    rating: '1800',
    theme: "Anastasia's Mate",
    fen: '5r1k/pp2N1pp/8/8/8/8/PP3PPP/4R1K1 b - - 0 25',
    setupMove: 'Rf7',
    solution: ['Ng6+', 'hxg6', 'Re8+', 'Kh7', 'Re3'],
  },
  {
    id: 'story-act3-03',
    rating: '1860',
    theme: "Boden's Mate",
    fen: '2kr4/ppp2ppp/2n5/8/4B3/2B5/PPP2PPP/2KR4 w - - 0 15',
    solution: ['Bf5+', 'Kb8', 'Rxd8+', 'Nxd8'],
  },
  {
    id: 'story-act3-04',
    rating: '1920',
    theme: 'Pawn Breakthrough',
    fen: '8/5ppp/8/5PPP/8/8/8/4K2k w - - 0 40',
    solution: ['g6', 'fxg6', 'h6', 'gxh6', 'f6'],
  },
  {
    id: 'story-act3-05',
    rating: '1980',
    theme: 'Seventh Rank Battery',
    fen: '6k1/5p1p/6p1/8/8/8/5RPP/4R1K1 b - - 0 30',
    setupMove: 'Kg7',
    solution: ['Re7', 'Kh6', 'Rfxf7', 'Kg5', 'Re5+'],
  },
  {
    id: 'story-act3-06',
    rating: '2040',
    theme: 'Overloading Mate',
    fen: '3r2k1/1p3ppp/p7/8/3Q4/8/PP3PPP/3R2K1 b - - 0 25',
    setupMove: 'Kf8',
    solution: ['Qxd8#'],
  },
  {
    id: 'story-act3-07',
    rating: '2090',
    theme: 'Fried Liver Motif',
    fen: 'r1b2rk1/pp1p1ppp/2n5/2b5/2B5/4PN2/PPP2PPP/RNBQ1RK1 b - - 0 8',
    setupMove: 'd6',
    solution: ['Ng5', 'h6', 'Nxf7', 'Rxf7', 'Bxf7+', 'Kxf7'],
  },
  {
    id: 'story-act3-08',
    rating: '2150',
    theme: 'Damiano Mate',
    fen: '5rk1/6pp/6P1/7Q/8/8/8/6K1 w - - 0 42',
    solution: ['Qxh7#'],
  },
];

function compilePuzzleFromSeed(seed: BuiltinPuzzleSeed, index: number): ChessPuzzle | null {
  try {
    const chess = new Chess(seed.fen);
    const startParts = seed.fen.trim().split(/\s+/);
    const startMoveNum = Number.parseInt(startParts[5] ?? '1', 10);
    let currentMoveNum = Number.isFinite(startMoveNum) && startMoveNum > 0 ? startMoveNum : 1;

    let setupMove: ChessPuzzleMove | undefined;
    if (seed.setupMove) {
      const m = chess.move(seed.setupMove);
      if (!m) return null;
      setupMove = {
        san: m.san,
        lan: m.lan,
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        color: m.color,
        moveNumber: currentMoveNum,
      };
      if (m.color === 'b') currentMoveNum++;
    }

    const solverColor = chess.turn();
    const solution: ChessPuzzleMove[] = [];

    for (let i = 0; i < seed.solution.length; i++) {
      const m = chess.move(seed.solution[i]);
      if (!m) return null;
      const moveNumber = i === 0 ? currentMoveNum : m.color === 'w' ? ++currentMoveNum : currentMoveNum;
      solution.push({
        san: m.san,
        lan: m.lan,
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        color: m.color,
        moveNumber,
      });
    }

    if (solution.length === 0) return null;

    return {
      id: seed.id,
      index,
      title: `Puzzle #${index + 1}`,
      fen: seed.fen,
      setupMove,
      solverColor,
      solution,
      rating: seed.rating,
      theme: seed.theme,
    };
  } catch {
    return null;
  }
}

export function createBuiltinStoryDeck(): ChessDeckStorage {
  const puzzles: ChessPuzzle[] = [];
  for (const seed of BUILTIN_PUZZLE_SEEDS) {
    const compiled = compilePuzzleFromSeed(seed, puzzles.length);
    if (compiled) {
      puzzles.push(compiled);
    }
  }

  return {
    fileName: 'Built-in Puzzles',
    uploadedAt: Date.now(),
    puzzles,
    totalBlocks: BUILTIN_PUZZLE_SEEDS.length,
    skippedCount: BUILTIN_PUZZLE_SEEDS.length - puzzles.length,
    isBuiltinStory: true,
  };
}
