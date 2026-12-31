/** Where the source lives. */
export const REPOSITORY = 'https://github.com/ignsm/tcf-ecrit';

export const TASK_TYPES = ['T1', 'T2', 'T3'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_LABEL: Record<TaskType, string> = { T1: 'Tâche 1', T2: 'Tâche 2', T3: 'Tâche 3' };

/** The whole expression écrite paper lasts 60 minutes. */
export const EXAM_SECONDS = 60 * 60;

/** The longest time limit offered for a single task, in minutes. */
export const MAX_TASK_MINUTES = 30;

/** Tâche 3 has two parts with their own word limits. */
export const T3_PARTS = [
  { min: 40, max: 60 },
  { min: 80, max: 120 },
] as const;

export interface WritingTask {
  id: string;
  type: TaskType;
  title: string;
  prompt: string;
  /** Source documents the candidate reacts to (Tâche 3). */
  documents: string[];
  minWords: number;
  maxWords: number;
  /** Recommended time. The exam only limits the total. */
  minutes: number;
  /** Pasted by the user: not in the bank, so it is saved along with the draft and the text. */
  custom?: true;
}

export const ERROR_KINDS = ['grammaire', 'orthographe', 'lexique', 'syntaxe', 'ponctuation', 'registre'] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];

export interface ReviewError {
  kind: ErrorKind | null;
  /** The fragment exactly as written. */
  wrong: string;
  right: string;
  rule: string;
}

export interface Review {
  /** ISO date, `YYYY-MM-DD`. */
  reviewedAt: string;
  /** TCF scale, 0 to 20. `null` when the text cannot be scored. */
  score: number | null;
  note: string;
  errors: ReviewError[];
  /** Model id for an API review, `null` for a pasted answer. */
  reviewer: string | null;
}

export type SessionMode = 'exam' | 'single';

export interface TextRecord {
  id: string;
  sessionId: string;
  taskId: string;
  /** The topic itself, when it was pasted by the user. */
  task?: WritingTask;
  type: TaskType;
  mode: SessionMode;
  startedAt: string;
  finishedAt: string;
  /** `null`: written without a time limit. */
  limitSeconds: number | null;
  /** The time ran out and the text was submitted automatically. */
  timedOut: boolean;
  /** Seconds the task was open. */
  spentSeconds: number;
  recommendedSeconds: number;
  words: number;
  text: string;
  review: Review | null;
}

/** A session in progress. Survives a page reload; the clock keeps running. */
export interface Draft {
  sessionId: string;
  mode: SessionMode;
  startedAt: string;
  /** `null`: no time limit, the clock only counts up. */
  limitSeconds: number | null;
  /** Index of the open task. */
  active: number;
  /** When the open task was opened: used to time each task. */
  activeSince: string;
  parts: { taskId: string; task?: WritingTask; text: string; seconds: number }[];
}
