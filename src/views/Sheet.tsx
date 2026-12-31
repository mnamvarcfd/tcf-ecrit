import { useEffect, useRef, useState } from 'react';
import { TASK_RULES } from '../domain/custom.ts';
import { clock } from '../domain/format.ts';
import { editPart, emptySheet, type Sheet, sheetLeft } from '../domain/sheet.ts';
import { T3_PARTS, TASK_LABEL, TASK_TYPES } from '../domain/types.ts';
import { wordStatus } from '../domain/words.ts';
import { STORAGE_FAILED, store, useStore } from '../store.ts';
import { ConfirmButton } from '../ui/ConfirmButton.tsx';
import { toast } from '../ui/toast.tsx';
import { SIGNS } from './editor/signs.ts';
import './editor/Editor.css';

const save = (sheet: Sheet) => {
  if (!store.setSheet(sheet)) toast(STORAGE_FAILED);
};

/** The question on the left, the text on the right. Everything can be copied and pasted. */
export function SheetView() {
  const { sheet, texts } = useStore();
  const [now, setNow] = useState(() => Date.now());
  const field = useRef<HTMLTextAreaElement>(null);
  const type = sheet.active;
  const part = sheet.parts[type];
  const rules = TASK_RULES[type];
  const status = wordStatus(part.text, { type, ...rules });
  const running = sheet.startedAt !== null;
  const left = sheetLeft(sheet, now);

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);

  const insertSign = (sign: string) => {
    field.current?.focus();
    // Deprecated, but the only way to insert text that Ctrl+Z can undo.
    document.execCommand('insertText', false, sign);
  };

  return (
    <div className="exam">
      <header className="exam-bar">
        <div className="exam-tabs" role="tablist" aria-label="Tâches">
          {TASK_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === type}
              className={t === type ? 'exam-tab active' : 'exam-tab'}
              onClick={() => save({ ...sheet, active: t })}
            >
              <b>{TASK_LABEL[t]}</b>
              <span>
                {TASK_RULES[t].minWords}–{TASK_RULES[t].maxWords} mots
              </span>
            </button>
          ))}
        </div>
        <div className={running && left <= 300 ? 'exam-clock low' : 'exam-clock'}>
          <span role="timer">{clock(left)}</span>
          <button type="button" className="link" onClick={() => save({ ...sheet, startedAt: running ? null : new Date().toISOString() })}>
            {running ? 'Remettre à zéro' : 'Démarrer'}
          </button>
        </div>
        <div className="exam-actions">
          {texts.length > 0 && <a href="#/textes">Anciens textes</a>}
          <ConfirmButton
            label="Tout effacer"
            question="Effacer les trois sujets et les trois textes ?"
            confirmLabel="Effacer"
            onConfirm={() => save(emptySheet())}
          />
        </div>
      </header>

      <div className="exam-body sheet-body">
        <section className="exam-sheet">
          <textarea
            key={type}
            lang="fr"
            value={part.question}
            onChange={(e) => save(editPart(sheet, { question: e.target.value }))}
            placeholder="Colle le sujet ici"
            spellCheck={false}
            aria-label="Sujet"
          />
        </section>

        <section className="exam-sheet">
          <div className="exam-signs" role="toolbar" aria-label="Caractères spéciaux">
            {SIGNS.map((sign) => (
              // onMouseDown is prevented so the click does not take the focus out of the text.
              <button key={sign} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insertSign(sign)}>
                {sign}
              </button>
            ))}
          </div>
          <textarea
            ref={field}
            key={type}
            lang="fr"
            value={part.text}
            onChange={(e) => save(editPart(sheet, { text: e.target.value }))}
            placeholder="Écris ici"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            aria-label="Texte de ta réponse"
          />
          <footer className={`exam-count ${status.state}`}>
            <strong>{status.words} mots</strong>
            <span>
              limite {rules.minWords}–{rules.maxWords}
            </span>
            {status.parts && <span>{status.parts.map((words, i) => `partie ${i + 1} : ${words} (${T3_PARTS[i].min}–${T3_PARTS[i].max})`).join(' · ')}</span>}
          </footer>
        </section>
      </div>
    </div>
  );
}
