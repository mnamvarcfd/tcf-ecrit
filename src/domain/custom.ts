import { T3_PARTS, type TaskType, type WritingTask } from './types.ts';

/** Official word limits and recommended time for a pasted topic. */
export const TASK_RULES: Record<TaskType, Pick<WritingTask, 'minWords' | 'maxWords' | 'minutes'>> = {
  T1: { minWords: 60, maxWords: 120, minutes: 10 },
  T2: { minWords: 120, maxWords: 150, minutes: 20 },
  T3: { minWords: 120, maxWords: 180, minutes: 30 },
};

const [COMPARE, OPINION] = T3_PARTS;
const T3_INSTRUCTION = `Comparez les deux points de vue (${COMPARE.min} à ${COMPARE.max} mots), puis donnez votre opinion (${OPINION.min} à ${OPINION.max} mots).`;

/** The heading that often comes along when a topic is copied: "Tâche 1 :", "TACHE 3". */
const HEADING = /^\s*t[âa]che\s*(?:n°\s*)?[1-3](?!\d)[ \t]*[:.–—-]?\s*/i;
/** A line that opens a source document: "Document 1 :", "Document n° 2". */
const DOCUMENT = /^[ \t]*document[ \t]*(?:n°[ \t]*)?[12](?!\d)[ \t]*[:.–—-]?[ \t]*/gim;

const TITLE_LENGTH = 70;

function titleOf(text: string): string {
  const line = text.split('\n')[0].trim();
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH).trimEnd()}…` : line;
}

/** Turns a pasted topic into a task, or `null` when there is nothing in it. */
export function customTask(type: TaskType, pasted: string, id: string): WritingTask | null {
  const body = pasted.normalize('NFC').replace(/\r\n?/g, '\n').replace(HEADING, '').trim();
  if (!body) return null;
  let prompt = body;
  let documents: string[] = [];
  if (type === 'T3') {
    const [before, ...rest] = body.split(DOCUMENT).map((s) => s.trim());
    documents = rest.filter(Boolean);
    prompt = before;
    // Topics are often published as a subject and two documents, without the instruction.
    if (!/\b40\b/.test(prompt)) prompt = [prompt, T3_INSTRUCTION].filter(Boolean).join('\n\n');
  }
  return { id, type, title: titleOf(prompt), prompt, documents, ...TASK_RULES[type], custom: true };
}

/** Reads a pasted topic saved with a text or a draft. `null` when it is absent or damaged. */
export function parseCustomTask(raw: unknown, type: TaskType, id: string): WritingTask | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { title, prompt, documents } = raw as Record<string, unknown>;
  if (typeof prompt !== 'string' || !prompt.trim()) return null;
  return {
    id,
    type,
    title: typeof title === 'string' && title.trim() ? title : titleOf(prompt),
    prompt,
    documents: Array.isArray(documents) ? documents.filter((d): d is string => typeof d === 'string' && d.trim() !== '') : [],
    ...TASK_RULES[type],
    custom: true,
  };
}
