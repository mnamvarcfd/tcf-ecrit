import { type Draft, EXAM_SECONDS, MAX_TASK_MINUTES, type SessionMode, type TaskType, type TextRecord, type WritingTask } from './types.ts';
import { countWords } from './words.ts';

/**
 * Picks a task of the given type among those written least often,
 * so the bank is exhausted before anything repeats.
 */
export function pickTask(type: TaskType, tasks: WritingTask[], texts: TextRecord[], random: () => number = Math.random): WritingTask | undefined {
  const used = new Map<string, number>();
  for (const t of texts) used.set(t.taskId, (used.get(t.taskId) ?? 0) + 1);
  const pool = tasks.filter((t) => t.type === type);
  const least = Math.min(...pool.map((t) => used.get(t.id) ?? 0));
  const fresh = pool.filter((t) => (used.get(t.id) ?? 0) === least);
  return fresh[Math.floor(random() * fresh.length)];
}

/**
 * Starts a session. A full exam always lasts 60 minutes.
 * A single task runs on `limitSeconds`: its recommended time by default, `null` for no limit.
 */
export function newDraft(mode: SessionMode, picked: WritingTask[], now: Date = new Date(), limitSeconds: number | null = picked[0].minutes * 60): Draft {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return {
    sessionId: `w-${stamp}`,
    mode,
    startedAt: now.toISOString(),
    limitSeconds: mode === 'exam' ? EXAM_SECONDS : limitSeconds,
    active: 0,
    activeSince: now.toISOString(),
    parts: picked.map((t) => ({ taskId: t.id, ...(t.custom && { task: t }), text: '', seconds: 0 })),
  };
}

/** When the time runs out, in milliseconds. `Infinity` without a limit. */
/** Time limits offered for a single task: the recommended time, then longer ones up to the maximum. */
export function limitChoices(task: WritingTask): number[] {
  return [...new Set([task.minutes, task.minutes + 5, task.minutes + 10, MAX_TASK_MINUTES])].filter((m) => m <= MAX_TASK_MINUTES);
}

export const endsAt = (draft: Draft) => (draft.limitSeconds === null ? Number.POSITIVE_INFINITY : Date.parse(draft.startedAt) + draft.limitSeconds * 1000);

/** Seconds spent on each task at `at`: what was accumulated plus the task open right now. */
export function spentSeconds(draft: Draft, at: number): number[] {
  const live = Math.max(0, (at - Date.parse(draft.activeSince)) / 1000);
  return draft.parts.map((p, i) => p.seconds + (i === draft.active ? live : 0));
}

export function setText(draft: Draft, text: string): Draft {
  return { ...draft, parts: draft.parts.map((p, i) => (i === draft.active ? { ...p, text } : p)) };
}

/** Opens another task and books the time spent on the one being left. */
export function switchTask(draft: Draft, index: number, at: number): Draft {
  if (index === draft.active || !draft.parts[index]) return draft;
  const seconds = spentSeconds(draft, at);
  return {
    ...draft,
    active: index,
    activeSince: new Date(at).toISOString(),
    parts: draft.parts.map((p, i) => ({ ...p, seconds: seconds[i] })),
  };
}

/** Turns a draft into saved texts. Time past the limit is not counted. */
export function finishDraft(draft: Draft, tasks: WritingTask[], at: number, timedOut: boolean): TextRecord[] {
  const end = Math.min(at, endsAt(draft));
  const seconds = spentSeconds(draft, end);
  return draft.parts.flatMap((part, i) => {
    const task = tasks.find((t) => t.id === part.taskId);
    if (!task) return [];
    return {
      id: `${draft.sessionId}-${i + 1}`,
      sessionId: draft.sessionId,
      taskId: task.id,
      ...(task.custom && { task }),
      type: task.type,
      mode: draft.mode,
      startedAt: draft.startedAt,
      finishedAt: new Date(end).toISOString(),
      limitSeconds: draft.limitSeconds,
      timedOut,
      spentSeconds: Math.round(seconds[i]),
      recommendedSeconds: task.minutes * 60,
      words: countWords(part.text),
      text: part.text,
      review: null,
    };
  });
}

export interface Pacing {
  /** Seconds over the recommended time for the open task, 0 when on time. */
  over: number;
  /** Later tasks not started yet. */
  untouched: number[];
  /** Recommended seconds for the untouched tasks. */
  needed: number;
}

/** How the open task eats into the time of the tasks that follow it. */
export function pacing(draft: Draft, tasks: (WritingTask | undefined)[], at: number): Pacing {
  const spent = spentSeconds(draft, at);
  const recommended = (tasks[draft.active]?.minutes ?? 0) * 60;
  const untouched = draft.parts.map((_, i) => i).filter((i) => i > draft.active && spent[i] < 1);
  return {
    over: recommended ? Math.max(0, spent[draft.active] - recommended) : 0,
    untouched,
    needed: untouched.reduce((sum, i) => sum + (tasks[i]?.minutes ?? 0) * 60, 0),
  };
}
