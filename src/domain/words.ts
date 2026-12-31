import type { TaskType } from './sheet.ts';

/** The official word limits. */
export const LIMITS: Record<TaskType, { min: number; max: number }> = {
  T1: { min: 60, max: 120 },
  T2: { min: 120, max: 150 },
  T3: { min: 120, max: 180 },
};

/**
 * Counts words by the official TCF rule: a word is any run of characters between two spaces.
 * "Un bon sujet" is 3 words, "C'est-à-dire" is 1 word.
 */
export const countWords = (input: string) => input.split(/\s+/).filter(Boolean).length;

export function wordState(words: number, type: TaskType): 'under' | 'ok' | 'over' {
  const { min, max } = LIMITS[type];
  return words < min ? 'under' : words > max ? 'over' : 'ok';
}
