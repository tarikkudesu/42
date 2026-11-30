export type TypingDurationMs = 15000 | 30000 | 60000;

export type TypingWordMode = 'standard' | 'code42';

export type TypingPhase = 'idle' | 'typing' | 'finished';

export interface TypingResults {
  wpm: number;
  cpm: number;
  accuracy: number;
  error: number;
  correctChars: number;
  incorrectChars: number;
  totalChars: number;
}

export interface TypingHistoryReplay {
  wordHistory: string;
  typedHistory: string;
}

export interface TypingSessionRecord {
  id: string;
  completedAt: number;
  durationMs: TypingDurationMs;
  wordMode: TypingWordMode;
  wpm: number;
  cpm: number;
  accuracy: number;
  error: number;
  totalChars: number;
}
