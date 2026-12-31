import { useState } from 'react';
import { customTask } from '../domain/custom.ts';
import { count } from '../domain/format.ts';
import { newDraft } from '../domain/session.ts';
import { EXAM_SECONDS, TASK_LABEL, TASK_TYPES, type TaskType } from '../domain/types.ts';
import { STORAGE_FAILED, store } from '../store.ts';
import { Icon } from '../ui/Icon.tsx';
import { toast } from '../ui/toast.tsx';

const EMPTY: Record<TaskType, string> = { T1: '', T2: '', T3: '' };

const PLACEHOLDER: Record<TaskType, string> = {
  T1: 'Colle ici le sujet de la tâche 1',
  T2: 'Colle ici le sujet de la tâche 2',
  T3: 'Colle ici le sujet de la tâche 3, avec « Document 1 » et « Document 2 »',
};

/** Topics pasted by the user. They are kept with the texts, in this browser only. */
export function OwnTopics() {
  const [pasted, setPasted] = useState(EMPTY);
  const [timed, setTimed] = useState(true);
  const stamp = Date.now().toString(36);
  const tasks = TASK_TYPES.flatMap((t) => customTask(t, pasted[t], `perso-${stamp}-${t.toLowerCase()}`) ?? []);
  const full = tasks.length === TASK_TYPES.length;
  const minutes = full ? EXAM_SECONDS / 60 : tasks.reduce((sum, t) => sum + t.minutes, 0);

  const start = () => {
    const draft = timed && full ? newDraft('exam', tasks) : newDraft('single', tasks, new Date(), timed ? minutes * 60 : null);
    if (!store.setDraft(draft)) toast(STORAGE_FAILED);
  };

  return (
    <>
      <h2 className="section-title">Mes sujets</h2>
      <div className="card own">
        <p>Copie tes sujets, colle-les ici et écris. Une seule tâche suffit. Les sujets restent dans ce navigateur.</p>
        {TASK_TYPES.map((t) => (
          <label key={t}>
            <span>{TASK_LABEL[t]}</span>
            <textarea
              lang="fr"
              rows={t === 'T3' ? 7 : 3}
              value={pasted[t]}
              placeholder={PLACEHOLDER[t]}
              onChange={(e) => setPasted({ ...pasted, [t]: e.target.value })}
            />
            {t === 'T3' && pasted.T3.trim() && (
              <small>{count(tasks.find((x) => x.type === 'T3')?.documents.length ?? 0, 'document reconnu', 'documents reconnus')} sur 2</small>
            )}
          </label>
        ))}
        <footer>
          <label className="own-timed">
            <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
            Chrono{tasks.length > 0 && ` · ${minutes} min`}
          </label>
          {Object.values(pasted).some(Boolean) && (
            <button type="button" className="link" onClick={() => setPasted(EMPTY)}>
              Vider
            </button>
          )}
          <button type="button" className="btn primary" disabled={!tasks.length} onClick={start}>
            Écrire
            <Icon name="arrow" size={16} />
          </button>
        </footer>
      </div>
    </>
  );
}
