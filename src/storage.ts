import { parseSheet, type Sheet } from './domain/sheet.ts';

export const SHEET_KEY = 'tcf-ecrit:sheet';
/** Texts and the session in progress written with the earlier, larger version of the app. */
const OLD_KEYS = ['tcf-ecrit:texts', 'tcf-ecrit:draft'];

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export const loadSheet = () => parseSheet(read(SHEET_KEY));

/** Returns `false` when the browser refuses to store it. */
export function saveSheet(sheet: Sheet): boolean {
  try {
    localStorage.setItem(SHEET_KEY, JSON.stringify(sheet));
    return true;
  } catch {
    return false;
  }
}

/** Texts left by the earlier version, as one readable file. Empty when there are none. */
export function oldTexts(): string {
  const [texts, draft] = OLD_KEYS.map(read);
  const parts = (draft as { parts?: unknown } | null)?.parts;
  const items = [...(Array.isArray(texts) ? texts : []), ...(Array.isArray(parts) ? parts : [])] as ({ startedAt?: unknown; text?: unknown } | null)[];
  return items
    .filter((item) => typeof item?.text === 'string' && item.text.trim())
    .map((item) => [typeof item?.startedAt === 'string' ? item.startedAt.slice(0, 10) : '', item?.text].filter(Boolean).join('\n'))
    .join('\n\n———\n\n');
}
