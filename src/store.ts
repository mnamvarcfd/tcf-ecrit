import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, parseSettings, type Settings } from './ai/settings.ts';
import { taskById } from './domain/bank.ts';
import { parseCustomTask } from './domain/custom.ts';
import { parseSheet, type Sheet } from './domain/sheet.ts';
import { type Draft, TASK_TYPES, type TextRecord } from './domain/types.ts';
import { parseTexts, type ReviewPatch } from './domain/validate.ts';

/**
 * Everything the app remembers lives in this browser's localStorage: one key per slice below,
 * plus a rescue copy of texts that could not be read (`TEXTS_BACKUP`).
 * The API key sits apart from the texts so that an export can never contain it.
 */
const KEYS = { texts: 'tcf-ecrit:texts', draft: 'tcf-ecrit:draft', sheet: 'tcf-ecrit:sheet', settings: 'tcf-ecrit:settings' } as const;
/** Raw copy of stored texts that could not be read in full, kept so nothing is lost for good. */
const TEXTS_BACKUP = 'tcf-ecrit:texts.backup';

export interface State {
  texts: TextRecord[];
  draft: Draft | null;
  sheet: Sheet;
  settings: Settings;
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function validCustom(task: unknown, id: string): boolean {
  const type = TASK_TYPES.find((t) => t === (task as { type?: unknown } | null | undefined)?.type);
  return type !== undefined && Array.isArray((task as { documents?: unknown }).documents) && parseCustomTask(task, type, id) !== null;
}

function parseDraft(raw: unknown): Draft | null {
  const d = raw as Draft | null;
  const valid =
    d !== null &&
    typeof d === 'object' &&
    typeof d.sessionId === 'string' &&
    !Number.isNaN(Date.parse(d.startedAt)) &&
    !Number.isNaN(Date.parse(d.activeSince)) &&
    (d.limitSeconds === null || (typeof d.limitSeconds === 'number' && d.limitSeconds > 0)) &&
    Array.isArray(d.parts) &&
    d.parts.length > 0 &&
    // A task removed from the bank cannot be resumed.
    d.parts.every(
      (p) =>
        typeof p?.taskId === 'string' && typeof p.text === 'string' && typeof p.seconds === 'number' && (validCustom(p.task, p.taskId) || taskById(p.taskId)),
    ) &&
    Number.isInteger(d.active) &&
    d.active >= 0 &&
    d.active < d.parts.length;
  return valid ? d : null;
}

/** Removes texts from the rescue copy, or the whole copy when `ids` is omitted. Returns `false` if storage refuses. */
function purgeBackup(ids?: Set<string>): boolean {
  try {
    const raw = localStorage.getItem(TEXTS_BACKUP);
    if (raw === null) return true;
    let kept: unknown[] | null = null;
    if (ids) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) kept = parsed.filter((item) => !ids.has((item as { id?: string } | null)?.id ?? ''));
      } catch {
        // Unreadable as a whole: a single text cannot be singled out, so the copy stays until "Tout effacer".
        return true;
      }
    }
    if (kept?.length) localStorage.setItem(TEXTS_BACKUP, JSON.stringify(kept));
    else if (kept || !ids) localStorage.removeItem(TEXTS_BACKUP);
    return true;
  } catch {
    return false;
  }
}

function loadTexts(): TextRecord[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEYS.texts);
  } catch {
    return [];
  }
  if (raw === null) return [];
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Handled below: unreadable data counts as a problem.
  }
  const { texts, problems } = parseTexts(parsed);
  if (problems.length) {
    // The next save would overwrite what could not be read. Keep the original aside.
    try {
      localStorage.setItem(TEXTS_BACKUP, raw);
    } catch {
      // Nothing more can be done without storage.
    }
  }
  return texts;
}

function load(): State {
  return {
    texts: loadTexts(),
    draft: parseDraft(read(KEYS.draft)),
    sheet: parseSheet(read(KEYS.sheet)),
    settings: parseSettings(read(KEYS.settings)),
  };
}

let state: State = load();
const listeners = new Set<() => void>();

/** Writes one slice and updates the state. Returns `false` when the browser refuses to store it. */
function commit<K extends keyof State>(key: K, value: State[K]): boolean {
  try {
    if (value === null) localStorage.removeItem(KEYS[key]);
    else localStorage.setItem(KEYS[key], JSON.stringify(value));
  } catch {
    return false;
  }
  state = { ...state, [key]: value };
  for (const listener of listeners) listener();
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changed the data: follow it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && !Object.values(KEYS).includes(event.key as (typeof KEYS)[keyof typeof KEYS])) return;
    state = load();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export const useStore = (): State => useSyncExternalStore(subscribe, () => state);

/** Every mutation returns `false` when the data could not be stored. */
export const store = {
  get: (): State => state,
  setSheet: (sheet: Sheet) => commit('sheet', sheet),
  setDraft: (draft: Draft | null) => commit('draft', draft),
  updateDraft: (fn: (draft: Draft) => Draft) => (state.draft ? commit('draft', fn(state.draft)) : false),
  /** Saves finished texts and closes the session in progress. */
  submit: (records: TextRecord[]) => {
    // Submitting the same session twice must not duplicate its texts.
    const ids = new Set(records.map((r) => r.id));
    return commit('texts', [...state.texts.filter((t) => !ids.has(t.id)), ...records]) && commit('draft', null);
  },
  applyReviews: (patches: ReviewPatch[]) =>
    commit(
      'texts',
      state.texts.map((t) => {
        const patch = patches.find((p) => p.textId === t.id);
        return patch ? { ...t, review: patch.review } : t;
      }),
    ),
  deleteText: (id: string) =>
    purgeBackup(new Set([id])) &&
    commit(
      'texts',
      state.texts.filter((t) => t.id !== id),
    ),
  /** Adds imported texts. An existing id is replaced, but a review made here is kept when the import has none. */
  importTexts: (incoming: TextRecord[]) => {
    const local = new Map(state.texts.map((t) => [t.id, t]));
    const imported = incoming.map((t) => ({ ...t, review: t.review ?? local.get(t.id)?.review ?? null }));
    const ids = new Set(imported.map((t) => t.id));
    const merged = [...state.texts.filter((t) => !ids.has(t.id)), ...imported].sort(
      (a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id),
    );
    return commit('texts', merged);
  },
  setSettings: (settings: Settings) => commit('settings', settings),
  /** Removes texts and their rescue copy, the session in progress and the API key. */
  clear: () => purgeBackup() && commit('texts', []) && commit('draft', null) && commit('sheet', parseSheet(null)) && commit('settings', DEFAULT_SETTINGS),
};

export const STORAGE_FAILED = 'Le navigateur refuse d’enregistrer (stockage plein ou navigation privée).';
