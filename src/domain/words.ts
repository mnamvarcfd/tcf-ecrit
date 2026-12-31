import type { WritingTask } from './types.ts';

/**
 * Counts words by the official TCF rule: a word is any run of characters between two spaces.
 * "Un bon sujet" is 3 words, "C'est-à-dire" is 1 word.
 */
export function countWords(input: string): number {
  return input.split(/\s+/).filter(Boolean).length;
}

/** Tâche 3 has two parts, separated by the first line break. */
export function splitParts(input: string): [string, string] {
  const body = input.trim();
  const cut = body.indexOf('\n');
  return cut === -1 ? [body, ''] : [body.slice(0, cut), body.slice(cut)];
}

export type WordState = 'under' | 'ok' | 'over';

export interface WordStatus {
  words: number;
  state: WordState;
  /** Tâche 3 only: words in each of the two parts. */
  parts: [number, number] | null;
}

export function wordStatus(text: string, task: Pick<WritingTask, 'type' | 'minWords' | 'maxWords'>): WordStatus {
  const words = countWords(text);
  const [first, second] = splitParts(text);
  return {
    words,
    state: words < task.minWords ? 'under' : words > task.maxWords ? 'over' : 'ok',
    parts: task.type === 'T3' ? [countWords(first), countWords(second)] : null,
  };
}

export const inRange = (words: number, task: WritingTask) => words >= task.minWords && words <= task.maxWords;
