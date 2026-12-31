import { parseCustomTask } from './custom.ts';
import { isoDate } from './format.ts';
import { ERROR_KINDS, type Review, type ReviewError, TASK_TYPES, type TextRecord } from './types.ts';
import { countWords } from './words.ts';

/** Input that cannot be accepted. `problems` are shown to the user as a list. */
export class ValidationError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(problems.join(' ; '));
    this.name = 'ValidationError';
    this.problems = problems;
  }
}

export const problemsOf = (error: unknown): string[] =>
  error instanceof ValidationError ? error.problems : [error instanceof Error ? error.message : String(error)];

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');
const isTime = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x));
/** A real calendar date as `YYYY-MM-DD`: "2026-13-45" has the right shape and is not one. */
function isDate(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const time = Date.parse(`${x}T00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(x);
}
const isPositive = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
const oneOf = <T extends string>(list: readonly T[], x: unknown): T | null =>
  typeof x === 'string' && (list as readonly string[]).includes(x) ? (x as T) : null;

/** Finds the JSON in a model answer: the whole text, a fenced block, or the outermost braces. */
export function extractJson(input: string): unknown {
  const source = input.trim();
  if (!source) throw new ValidationError(['La réponse est vide.']);
  const candidates = [source];
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) candidates.push(fenced[1].trim());
  const first = source.search(/[{[]/);
  const last = Math.max(source.lastIndexOf('}'), source.lastIndexOf(']'));
  if (first !== -1 && last > first) candidates.push(source.slice(first, last + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next candidate.
    }
  }
  throw new ValidationError(['Aucun JSON valide dans la réponse. Colle la réponse en entier, avec le bloc JSON.']);
}

function parseError(raw: unknown, at: string, problems: string[]): ReviewError | null {
  if (!isObject(raw)) {
    problems.push(`${at} : objet { wrong, right, rule } attendu`);
    return null;
  }
  const wrong = text(raw.wrong);
  if (!wrong) {
    problems.push(`${at}.wrong : le fragment fautif est obligatoire`);
    return null;
  }
  const kind = typeof raw.kind === 'string' ? raw.kind.toLowerCase() : raw.kind;
  return { kind: oneOf(ERROR_KINDS, kind), wrong, right: text(raw.right), rule: text(raw.rule) };
}

interface ReviewMeta {
  today: string;
  reviewer: string | null;
  /** Keep the date and reviewer found in the data. Only for our own exports: a model answer must not set them. */
  stored?: boolean;
}

function parseReview(raw: Record<string, unknown>, at: string, meta: ReviewMeta, problems: string[]): Review | null {
  const score = raw.score ?? null;
  if (score !== null && (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 20)) {
    problems.push(`${at}.score : nombre de 0 à 20 ou null attendu`);
    return null;
  }
  if (raw.errors != null && !Array.isArray(raw.errors)) {
    problems.push(`${at}.errors : tableau attendu`);
    return null;
  }
  const before = problems.length;
  const errors = ((raw.errors as unknown[] | undefined) ?? []).map((e, i) => parseError(e, `${at}.errors[${i}]`, problems));
  if (problems.length > before) return null;
  return {
    reviewedAt: meta.stored && isDate(raw.reviewedAt) ? raw.reviewedAt : meta.today,
    score,
    note: text(raw.note),
    errors: errors as ReviewError[],
    reviewer: meta.stored && typeof raw.reviewer === 'string' ? raw.reviewer : meta.reviewer,
  };
}

export interface ReviewPatch {
  textId: string;
  review: Review;
}

/**
 * Validates a model answer with scores. Accepts `{ reviews: [...] }`, a bare array or a single review.
 * Throws `ValidationError` listing every problem; nothing is accepted partially.
 */
export function parseReviews(raw: unknown, textIds: string[], meta: { today: string; reviewer: string | null }): ReviewPatch[] {
  const list = isObject(raw) && Array.isArray(raw.reviews) ? raw.reviews : Array.isArray(raw) ? raw : isObject(raw) && raw.textId != null ? [raw] : null;
  if (!list) throw new ValidationError(['Format attendu : { "reviews": [ { "textId": "…", "score": 9, … } ] }']);
  if (!list.length) throw new ValidationError(['La réponse ne contient aucune correction.']);
  const problems: string[] = [];
  const patches: ReviewPatch[] = [];
  const seen = new Set<string>();
  for (const [i, item] of list.entries()) {
    const at = `reviews[${i}]`;
    if (!isObject(item)) {
      problems.push(`${at} : objet attendu`);
      continue;
    }
    const textId = text(item.textId);
    if (!textIds.includes(textId)) {
      problems.push(`${at}.textId : aucun texte « ${textId} »`);
      continue;
    }
    if (seen.has(textId)) {
      problems.push(`${at}.textId : le texte « ${textId} » est corrigé deux fois`);
      continue;
    }
    seen.add(textId);
    const review = parseReview(item, at, meta, problems);
    if (review) patches.push({ textId, review });
  }
  if (problems.length) throw new ValidationError(problems);
  return patches;
}

function parseText(raw: unknown, at: string, problems: string[]): TextRecord | null {
  if (!isObject(raw)) {
    problems.push(`${at} : objet attendu`);
    return null;
  }
  const id = text(raw.id);
  const type = oneOf(TASK_TYPES, raw.type);
  const local: string[] = [];
  if (!/^[\w-]+$/.test(id)) local.push('id : lettres, chiffres, « - » et « _ » uniquement');
  if (!text(raw.taskId)) local.push('taskId obligatoire');
  if (!type) local.push(`type : ${TASK_TYPES.join(' | ')} attendu`);
  if (typeof raw.text !== 'string') local.push('text : chaîne attendue');
  if (!isTime(raw.startedAt) || !isTime(raw.finishedAt)) local.push('startedAt et finishedAt : date ISO attendue');
  if (raw.limitSeconds != null && !isPositive(raw.limitSeconds)) local.push('limitSeconds : nombre supérieur à 0 ou null attendu');
  let review: Review | null = null;
  if (raw.review != null) {
    if (isObject(raw.review))
      review = parseReview(
        raw.review,
        'review',
        { today: isTime(raw.finishedAt) ? isoDate(new Date(raw.finishedAt)) : isoDate(), reviewer: null, stored: true },
        local,
      );
    else local.push('review : objet attendu');
  }
  if (local.length || !type) {
    problems.push(...local.map((p) => `${at} : ${p}`));
    return null;
  }
  const body = raw.text as string;
  const task = parseCustomTask(raw.task, type, text(raw.taskId));
  const seconds = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : 0);
  return {
    id,
    sessionId: text(raw.sessionId) || id,
    taskId: text(raw.taskId),
    ...(task && { task }),
    type,
    mode: raw.mode === 'single' ? 'single' : 'exam',
    startedAt: raw.startedAt as string,
    finishedAt: raw.finishedAt as string,
    limitSeconds: (raw.limitSeconds ?? null) as number | null,
    timedOut: raw.timedOut === true,
    spentSeconds: seconds(raw.spentSeconds),
    recommendedSeconds: seconds(raw.recommendedSeconds),
    // Never trust a stored count: the text is the source of truth.
    words: countWords(body),
    text: body,
    review,
  };
}

/**
 * Reads saved texts, from storage or from an exported file (`{ texts: [...] }` or a bare array).
 * Invalid records are skipped and reported in `problems`.
 */
export function parseTexts(raw: unknown): { texts: TextRecord[]; problems: string[] } {
  const list = isObject(raw) && Array.isArray(raw.texts) ? raw.texts : raw;
  if (!Array.isArray(list)) return { texts: [], problems: ['Tableau de textes attendu.'] };
  const texts: TextRecord[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [i, item] of list.entries()) {
    const record = parseText(item, `Texte ${i + 1}`, problems);
    if (!record) continue;
    if (seen.has(record.id)) {
      problems.push(`Texte ${i + 1} : l’id « ${record.id} » apparaît deux fois`);
      continue;
    }
    seen.add(record.id);
    texts.push(record);
  }
  return { texts, problems };
}
