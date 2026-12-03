import { useState } from 'react';
import { loadBoardPreferences, saveBoardPreferences } from '../services/puzzleStorage';
import type { ChessBoardPreferences } from '../types';
import { StockfishPlayPanel } from './StockfishPlayPanel';

interface ChessStockfishPageProps {
  onOpenChessSettings?: () => void;
}

export function ChessStockfishPage({ onOpenChessSettings }: ChessStockfishPageProps) {
  const [boardPrefs, setBoardPrefs] = useState<ChessBoardPreferences>(() => loadBoardPreferences());

  const toggleMute = () => {
    setBoardPrefs((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveBoardPreferences(next);
      return next;
    });
  };

  return (
    <div className="h-full min-h-0 overflow-hidden">
      <StockfishPlayPanel
        boardPrefs={boardPrefs}
        onToggleMute={toggleMute}
        onOpenChessSettings={onOpenChessSettings}
      />
    </div>
  );
}
