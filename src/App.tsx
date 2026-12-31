import { useEffect, useRef, useState } from 'react';
import { clock, editPart, emptySheet, type Sheet, secondsLeft, TASK_TYPES } from './domain/sheet.ts';
import { countWords, LIMITS, wordState } from './domain/words.ts';
import { loadSheet, oldTexts, SHEET_KEY, saveSheet } from './storage.ts';

/** French characters, as on the exam computer. */
const SIGNS = ['à', 'â', 'ç', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ù', 'û', 'ü', 'œ', 'æ', '«', '»', '’', '–'];

/** The question on the left, the answer on the right, a clock on top. */
export function App() {
  const [sheet, setSheet] = useState(loadSheet);
  const [saved, setSaved] = useState(true);
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [old] = useState(oldTexts);
  const field = useRef<HTMLTextAreaElement>(null);

  const type = sheet.active;
  const part = sheet.parts[type];
  const words = countWords(part.text);
  const running = sheet.startedAt !== null;
  const left = secondsLeft(sheet, now);

  const update = (next: Sheet) => {
    setSheet(next);
    setSaved(saveSheet(next));
  };

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);

  // Another tab changed the sheet: follow it, so the two never overwrite each other.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SHEET_KEY || event.key === null) setSheet(loadSheet());
    };
    addEventListener('storage', onStorage);
    return () => removeEventListener('storage', onStorage);
  }, []);

  const insertSign = (sign: string) => {
    field.current?.focus();
    // Deprecated, but the only way to insert text that Ctrl+Z can undo.
    document.execCommand('insertText', false, sign);
  };

  return (
    <div className="page">
      <header>
        <div className="tabs" role="tablist" aria-label="Tâches">
          {TASK_TYPES.map((t, i) => (
            <button key={t} type="button" role="tab" aria-selected={t === type} onClick={() => update({ ...sheet, active: t })}>
              Tâche {i + 1}
            </button>
          ))}
        </div>
        <div className={running && left <= 300 ? 'clock low' : 'clock'}>
          <span role="timer">{clock(left)}</span>
          <button type="button" className="link" onClick={() => update({ ...sheet, startedAt: running ? null : new Date().toISOString() })}>
            {running ? 'Remettre à zéro' : 'Démarrer'}
          </button>
        </div>
        <div className="actions">
          {old && (
            <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(old)}`} download="anciens-textes.txt">
              Anciens textes
            </a>
          )}
          {asking ? (
            <>
              <button
                type="button"
                className="link danger"
                onClick={() => {
                  update(emptySheet());
                  setAsking(false);
                }}
              >
                Oui, tout effacer
              </button>
              <button type="button" className="link" onClick={() => setAsking(false)}>
                Annuler
              </button>
            </>
          ) : (
            <button type="button" className="link" onClick={() => setAsking(true)}>
              Tout effacer
            </button>
          )}
        </div>
      </header>

      {!saved && (
        <p className="warning" role="alert">
          Le navigateur refuse d’enregistrer : copie ton texte avant de fermer la page.
        </p>
      )}

      <main>
        <section>
          <textarea
            key={type}
            value={part.question}
            onChange={(e) => update(editPart(sheet, { question: e.target.value }))}
            placeholder="Colle le sujet ici"
            spellCheck={false}
            aria-label="Sujet"
          />
        </section>
        <section>
          <div className="signs" role="toolbar" aria-label="Caractères spéciaux">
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
            value={part.text}
            onChange={(e) => update(editPart(sheet, { text: e.target.value }))}
            placeholder="Écris ici"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            aria-label="Texte de ta réponse"
          />
          <footer className={wordState(words, type)}>
            {words} / {LIMITS[type].min}–{LIMITS[type].max} mots
          </footer>
        </section>
      </main>
    </div>
  );
}
