import type { TypingResults } from '../types';

export function isAllowedTypingKey(key: string, code: string, ctrlKey: boolean, metaKey: boolean, altKey: boolean): boolean {
  if (ctrlKey || metaKey || altKey) return false;
  if (key === 'Backspace') return true;
  if (code.startsWith('Key') || code === 'Space' || code === 'Minus') return true;
  if (key.length === 1 && /^[a-zA-Z0-9\-\s]$/.test(key)) return true;
  return false;
}

export function calculateAccuracy(expectedWord: string, typedWord: string) {
  if (typedWord.length === 0) {
    return {
      correctChars: 0,
      incorrectChars: 0,
      accuracy: 0,
    };
  }

  let correctChars = 0;
  for (let i = 0; i < typedWord.length; i++) {
    if (typedWord[i] === expectedWord[i]) {
      correctChars++;
    }
  }

  return {
    correctChars,
    incorrectChars: typedWord.length - correctChars,
    accuracy: (correctChars / typedWord.length) * 100,
  };
}

export function calculateTypingResults(
  expectedWord: string,
  typedWord: string,
  elapsedMs: number,
): TypingResults {
  const { correctChars, incorrectChars, accuracy } = calculateAccuracy(expectedWord, typedWord);
  const safeMinutes = Math.max(elapsedMs / 60000, 1 / 60);
  const wordsTyped = typedWord.length / 5;
  const grossWpm = wordsTyped / safeMinutes;
  const wpm = typedWord.length > 0 ? Math.max(0, Math.round(grossWpm * (accuracy / 100))) : 0;
  const cpm = typedWord.length > 0 ? Math.round(typedWord.length / safeMinutes) : 0;
  const error = typedWord.length > 0 ? Math.max(0, 100 - accuracy) : 0;

  return {
    wpm,
    cpm,
    accuracy,
    error,
    correctChars,
    incorrectChars,
    totalChars: typedWord.length,
  };
}
