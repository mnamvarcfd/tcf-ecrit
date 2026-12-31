import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SOURCES, taskOf } from '../../domain/bank.ts';
import { clock, minutesText } from '../../domain/format.ts';
import { endsAt, finishDraft, pacing, setText, spentSeconds, switchTask } from '../../domain/session.ts';
import { type Draft, T3_PARTS, TASK_LABEL } from '../../domain/types.ts';
import { wordStatus } from '../../domain/words.ts';
import { STORAGE_FAILED, store } from '../../store.ts';
import { copy } from '../../ui/browser.ts';
import { toast } from '../../ui/toast.tsx';
import type { FinishedSession } from './Finished.tsx';
import './Editor.css';

/**
 * Input types the exam editor refuses: clipboard, undo and anything that replaces text for the candidate.
 * `insertReplacementText` covers autocorrect, system substitutions and spellcheck suggestions.
 */
const BLOCKED_INPUT = new Set([
  'historyUndo',
  'historyRedo',
  'insertFromPaste',
  'insertFromDrop',
  'insertFromYank',
  'insertReplacementText',
  'deleteByCut',
  'deleteByDrag',
]);
const BLOCKED_SHORTCUTS = new Set(['z', 'y', 'c', 'x', 'v']);

const SIGNS = ['à', 'â', 'ç', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ù', 'û', 'ü', 'œ', 'æ', '«', '»', '’', '–'];

const prevent = (event: { preventDefault: () => void }) => event.preventDefault();

type Confirm = 'submit' | 'abandon' | null;

export function Editor({ draft, onFinished }: { draft: Draft; onFinished: (session: FinishedSession) => void }) {
  const end = endsAt(draft);
  const [now, setNow] = useState(() => Date.now());
  const [locked, setLocked] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [upper, setUpper] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  /** Where to put the caret after a special character is inserted. */
  const caret = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  // `beforeinput` is not a React event: it has to be attached to the element.
  // The textarea is remounted for each task, hence the dependency.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const onBeforeInput = (event: InputEvent) => {
      if (BLOCKED_INPUT.has(event.inputType)) event.preventDefault();
    };
    el.addEventListener('beforeinput', onBeforeInput);
    return () => el.removeEventListener('beforeinput', onBeforeInput);
  }, [draft.active]);

  useLayoutEffect(() => {
    const el = field.current;
    if (el && caret.current !== null) {
      el.focus();
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  const tasks = draft.parts.map(taskOf);
  const timed = draft.limitSeconds !== null;
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const spent = spentSeconds(draft, Math.min(now, end));
  const part = draft.parts[draft.active];
  const task = tasks[draft.active];

  const finish = (timedOut: boolean) => {
    setLocked(true);
    const records = finishDraft(
      draft,
      tasks.flatMap((t) => t ?? []),
      Date.now(),
      timedOut,
    );
    if (store.submit(records)) onFinished({ timedOut, ids: records.map((r) => r.id) });
    else setSaveFailed(true);
  };

  // Time is up: the field locks and the texts are submitted as they are.
  useEffect(() => {
    if (left === 0 && !locked) finish(true);
  }, [left, locked]);

  const write = (text: string) => {
    if (!store.updateDraft((d) => setText(d, text))) toast(STORAGE_FAILED);
  };

  const insertSign = (sign: string) => {
    const el = field.current;
    if (!el || locked) return;
    caret.current = el.selectionStart + sign.length;
    write(part.text.slice(0, el.selectionStart) + sign + part.text.slice(el.selectionEnd));
  };

  const open = (index: number) => {
    if (locked) return;
    store.updateDraft((d) => switchTask(d, index, Date.now()));
    requestAnimationFrame(() => field.current?.focus());
  };

  if (!task) return null;
  const status = wordStatus(part.text, task);
  const recommended = task.minutes * 60;
  const advice = draft.mode === 'exam' ? adviceText(draft, tasks, Math.min(now, end), left) : '';

  return (
    <div className={locked ? 'exam locked' : 'exam'}>
      <header className="exam-bar">
        <div className="exam-tabs" role="tablist" aria-label="Tâches">
          {draft.parts.map((p, i) => {
            const t = tasks[i];
            if (!t) return null;
            return (
              <button
                key={p.taskId}
                type="button"
                role="tab"
                aria-selected={i === draft.active}
                className={i === draft.active ? 'exam-tab active' : 'exam-tab'}
                disabled={locked}
                onClick={() => open(i)}
              >
                <b>{TASK_LABEL[t.type]}</b>
                <span className={spent[i] > t.minutes * 60 ? 'late' : ''}>
                  {clock(spent[i])} sur {clock(t.minutes * 60)}
                </span>
              </button>
            );
          })}
        </div>
        <div className={timed && left <= 300 ? 'exam-clock low' : 'exam-clock'} role="timer" aria-label={timed ? 'Temps restant' : 'Temps écoulé'}>
          {timed ? clock(left) : clock(spent.reduce((a, b) => a + b, 0))}
          {!timed && <small>sans limite</small>}
        </div>
        <div className="exam-actions">
          {confirm === 'submit' && (
            <>
              <span>Rendre tous les textes ? C’est définitif.</span>
              <button type="button" className="btn primary" onClick={() => finish(false)}>
                Rendre
              </button>
            </>
          )}
          {confirm === 'abandon' && (
            <>
              <span>Quitter sans enregistrer ? Les textes seront perdus.</span>
              <button type="button" className="btn" onClick={() => store.setDraft(null)}>
                Quitter
              </button>
            </>
          )}
          {confirm ? (
            <button type="button" className="btn" onClick={() => setConfirm(null)}>
              Non
            </button>
          ) : (
            <>
              <button type="button" className="link" disabled={locked} onClick={() => setConfirm('abandon')}>
                Abandonner
              </button>
              <button type="button" className="btn primary" disabled={locked} onClick={() => setConfirm('submit')}>
                Rendre
              </button>
            </>
          )}
        </div>
      </header>

      {/* Always rendered so the layout does not jump when the advice appears. */}
      <p className={advice && !locked ? 'exam-advice warn' : 'exam-advice'}>
        {locked ? '' : advice || `Temps conseillé pour cette tâche : ${minutesText(recommended)}.`}
      </p>

      <div className="exam-body">
        <section className="exam-task" lang="fr">
          <h2>
            {TASK_LABEL[task.type]}
            <small>
              {task.minWords}–{task.maxWords} mots
            </small>
          </h2>
          <small>
            {task.source ? SOURCES[task.source].label : 'Mon sujet'}
            {task.combination && ` · Combinaison ${task.combination}`}
          </small>
          <p>{task.prompt}</p>
          {task.documents.map((document, i) => (
            <blockquote key={document}>
              <span>Document {i + 1}</span>
              {document}
            </blockquote>
          ))}
        </section>

        <section className="exam-sheet">
          <div className="exam-signs" role="toolbar" aria-label="Caractères spéciaux">
            {SIGNS.map((s) => {
              const sign = upper ? s.toLocaleUpperCase('fr') : s;
              return (
                // onMouseDown is prevented so the click does not take the focus out of the text.
                <button key={s} type="button" disabled={locked} onMouseDown={prevent} onClick={() => insertSign(sign)}>
                  {sign}
                </button>
              );
            })}
            <button
              type="button"
              className={upper ? 'case on' : 'case'}
              aria-pressed={upper}
              disabled={locked}
              onMouseDown={prevent}
              onClick={() => setUpper(!upper)}
            >
              Aa
            </button>
          </div>
          <textarea
            ref={field}
            key={draft.active}
            // biome-ignore lint/a11y/noAutofocus: the editor is a full-screen exam; typing must start at once
            autoFocus
            value={part.text}
            readOnly={locked}
            onChange={(e) => {
              // Second line of defence: undo from the browser's Edit menu cannot be cancelled in `beforeinput`
              // everywhere. Ignoring the change makes React restore the previous text.
              if (BLOCKED_INPUT.has((e.nativeEvent as InputEvent).inputType)) return;
              write(e.target.value);
            }}
            onPaste={(e) => {
              e.preventDefault();
              toast('Collage désactivé, comme à l’examen');
            }}
            onCopy={prevent}
            onCut={prevent}
            onDrop={prevent}
            onDragStart={prevent}
            onContextMenu={prevent}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && BLOCKED_SHORTCUTS.has(e.key.toLowerCase())) e.preventDefault();
            }}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            aria-label="Texte de ta réponse"
          />
          <footer className={`exam-count ${status.state}`}>
            <strong>
              {status.words} {status.state === 'under' ? '— trop peu' : status.state === 'over' ? '— trop' : '— dans la limite'}
            </strong>
            <span>
              limite {task.minWords}–{task.maxWords} mots
            </span>
            {status.parts && (
              <span>
                {status.parts.map((words, i) => `partie ${i + 1} : ${words} (${T3_PARTS[i].min}–${T3_PARTS[i].max})`).join(' · ')} — sépare-les par un saut de
                ligne
              </span>
            )}
          </footer>
        </section>
      </div>

      {saveFailed && (
        <div className="exam-lock" role="alert">
          <strong>Textes non enregistrés</strong>
          <p>{STORAGE_FAILED}</p>
          <p>Copie-les pour ne rien perdre, libère de la place, puis réessaie.</p>
          <button type="button" className="btn" onClick={() => void copy(draft.parts.map((p) => p.text).join('\n\n———\n\n'), 'Textes copiés')}>
            Copier les textes
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setSaveFailed(false);
              finish(left === 0);
            }}
          >
            Réessayer
          </button>
        </div>
      )}
    </div>
  );
}

/** One line of coaching: what the time spent on this task costs the following ones. */
function adviceText(draft: Draft, tasks: ReturnType<typeof taskOf>[], at: number, left: number): string {
  const { over, untouched, needed } = pacing(draft, tasks, at);
  const names = untouched.flatMap((i) => (tasks[i] ? TASK_LABEL[tasks[i].type] : [])).join(', ');
  if (over > 0 && untouched.length)
    return `Temps conseillé dépassé de ${minutesText(over)}. Il reste ${minutesText(left)} au lieu de ${minutesText(needed)} pour ${names}.`;
  if (over > 0) return `Temps conseillé dépassé de ${minutesText(over)}.`;
  if (untouched.length && left < needed) return `Il reste ${minutesText(left)} pour ${names} (conseillé : ${minutesText(needed)}) : conclus.`;
  return '';
}
