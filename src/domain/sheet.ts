export const TASK_TYPES = ['T1', 'T2', 'T3'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export interface SheetPart {
  question: string;
  text: string;
}

/** One pasted question and one text per task, kept until the user clears them. */
export interface Sheet {
  active: TaskType;
  /** When the clock was started, `null` when it is off. */
  startedAt: string | null;
  parts: Record<TaskType, SheetPart>;
}

/** The whole expression écrite paper lasts 60 minutes. */
const EXAM_SECONDS = 60 * 60;

const blank = (): SheetPart => ({ question: '', text: '' });
export const emptySheet = (): Sheet => ({ active: 'T1', startedAt: null, parts: { T1: blank(), T2: blank(), T3: blank() } });

export const editPart = (sheet: Sheet, patch: Partial<SheetPart>): Sheet => ({
  ...sheet,
  parts: { ...sheet.parts, [sheet.active]: { ...sheet.parts[sheet.active], ...patch } },
});

/** Seconds left on the clock. It only informs: nothing locks at zero. */
export const secondsLeft = (sheet: Sheet, now: number) =>
  sheet.startedAt === null ? EXAM_SECONDS : Math.min(EXAM_SECONDS, Math.max(0, Math.ceil(EXAM_SECONDS - (now - Date.parse(sheet.startedAt)) / 1000)));

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Reads a saved sheet. Whatever is damaged is replaced by an empty value, the rest is kept. */
export function parseSheet(raw: unknown): Sheet {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as {
    active?: unknown;
    startedAt?: unknown;
    parts?: Partial<Record<TaskType, unknown>> | null;
  };
  const sheet = emptySheet();
  sheet.active = TASK_TYPES.find((t) => t === r.active) ?? 'T1';
  if (typeof r.startedAt === 'string' && !Number.isNaN(Date.parse(r.startedAt))) sheet.startedAt = r.startedAt;
  for (const t of TASK_TYPES) {
    const part = r.parts?.[t] as Partial<SheetPart> | null | undefined;
    if (typeof part?.question === 'string') sheet.parts[t].question = part.question;
    if (typeof part?.text === 'string') sheet.parts[t].text = part.text;
  }
  return sheet;
}
