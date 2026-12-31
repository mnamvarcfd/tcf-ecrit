import { taskOf } from '../../domain/bank.ts';
import { count, minutesText } from '../../domain/format.ts';
import { TASK_LABEL } from '../../domain/types.ts';
import { inRange } from '../../domain/words.ts';
import { useStore } from '../../store.ts';
import './Editor.css';

export interface FinishedSession {
  timedOut: boolean;
  ids: string[];
}

/** The screen shown right after the texts are submitted. */
export function Finished({ session, onClose }: { session: FinishedSession; onClose: () => void }) {
  const texts = useStore().texts.filter((t) => session.ids.includes(t.id));
  return (
    <div className="exam locked">
      <div className="exam-done">
        <h1>{session.timedOut ? 'Temps écoulé' : 'Textes rendus'}</h1>
        <p>
          {session.timedOut ? 'Éditeur verrouillé. ' : ''}
          Les textes sont enregistrés et attendent la correction. Ils ne sont plus modifiables.
        </p>
        <ul className="card rows">
          {texts.map((t) => {
            const task = taskOf(t);
            return (
              <li key={t.id} className="done-row">
                <span className="tag">{TASK_LABEL[t.type]}</span>
                <span>{task?.title ?? t.taskId}</span>
                <span className={task && inRange(t.words, task) ? 'good-text' : 'bad-text'}>
                  {count(t.words, 'mot', 'mots')}
                  {task ? ` sur ${task.minWords}–${task.maxWords}` : ''}
                </span>
                <span className={t.recommendedSeconds && t.spentSeconds > t.recommendedSeconds ? 'bad-text' : ''}>
                  {minutesText(t.spentSeconds)}
                  {t.recommendedSeconds ? ` (conseillé : ${minutesText(t.recommendedSeconds)})` : ''}
                </span>
              </li>
            );
          })}
        </ul>
        <button type="button" className="btn primary" onClick={onClose}>
          Voir mes textes et faire corriger
        </button>
      </div>
    </div>
  );
}
