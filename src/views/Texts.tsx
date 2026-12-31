import { useState } from 'react';
import { taskOf } from '../domain/bank.ts';
import { count, dateText, minutesText, nclc, scoreText } from '../domain/format.ts';
import { TASK_LABEL, type TextRecord } from '../domain/types.ts';
import { inRange } from '../domain/words.ts';
import { STORAGE_FAILED, store, useStore } from '../store.ts';
import { copy } from '../ui/browser.ts';
import { ConfirmButton } from '../ui/ConfirmButton.tsx';
import { ErrorRow } from '../ui/ErrorRow.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Empty, PageHead } from '../ui/layout.tsx';
import { toast } from '../ui/toast.tsx';
import { ReviewDialog } from './ReviewDialog.tsx';

export function TextsView() {
  const { texts } = useStore();
  const [reviewing, setReviewing] = useState<TextRecord[] | null>(null);
  const pending = texts.filter((t) => !t.review);
  const sessions = [...new Set(texts.map((t) => t.sessionId))].reverse();

  return (
    <>
      <PageHead
        title="Mes textes"
        lead="Chaque texte rendu, avec le temps passé, le nombre de mots, la note et les erreurs. Un texte rendu ne se modifie plus."
      >
        {pending.length > 0 && (
          <button type="button" className="btn primary" onClick={() => setReviewing(pending)}>
            <Icon name="sparkle" />
            Faire corriger · {pending.length}
          </button>
        )}
      </PageHead>

      {!sessions.length && (
        <Empty title="Pas encore de textes">
          <a href="#/simulation">Écris le premier</a> : il apparaîtra ici.
        </Empty>
      )}

      {sessions.map((id) => (
        <Session key={id} texts={texts.filter((t) => t.sessionId === id)} onReview={(record) => setReviewing([record])} />
      ))}

      {reviewing && <ReviewDialog texts={reviewing} onClose={() => setReviewing(null)} />}
    </>
  );
}

function Session({ texts, onReview }: { texts: TextRecord[]; onReview: (record: TextRecord) => void }) {
  const first = texts[0];
  const total = texts.reduce((sum, t) => sum + t.spentSeconds, 0);
  return (
    <section className="group">
      <h2>
        {dateText(first.startedAt)} · {first.mode === 'exam' ? 'examen complet' : count(texts.length, 'tâche', 'tâches')}
        <span>
          {minutesText(total)}
          {first.limitSeconds === null ? ' · sans chrono' : ` sur ${minutesText(first.limitSeconds)}`}
          {first.timedOut ? ' · temps écoulé' : ''}
        </span>
      </h2>
      <ul className="card rows">
        {texts.map((record) => (
          <TextRow key={record.id} record={record} onReview={() => onReview(record)} />
        ))}
      </ul>
    </section>
  );
}

function TextRow({ record, onReview }: { record: TextRecord; onReview: () => void }) {
  const [open, setOpen] = useState(false);
  const task = taskOf(record);
  const late = record.recommendedSeconds > 0 && record.spentSeconds > record.recommendedSeconds;
  const { review } = record;
  const level = review?.score == null ? null : nclc(review.score);

  return (
    <li className={open ? 'text-item open' : 'text-item'}>
      <button type="button" className="text-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="tag">{TASK_LABEL[record.type]}</span>
        <span className="text-title">{task?.title ?? record.taskId}</span>
        <span className={task && !inRange(record.words, task) ? 'bad-text' : ''}>{count(record.words, 'mot', 'mots')}</span>
        <span className={late ? 'bad-text' : ''}>
          {minutesText(record.spentSeconds)}
          {record.recommendedSeconds ? ` / ${minutesText(record.recommendedSeconds)}` : ''}
        </span>
        <span className="text-score">{review ? scoreText(review.score) : <em>à corriger</em>}</span>
        <Icon name="chevron" />
      </button>
      {open && (
        <div className="text-body">
          {task && (
            <p className="text-prompt" lang="fr">
              {task.prompt}
              {record.task?.documents.map((d, i) => `\n\nDocument ${i + 1} : ${d}`)}
            </p>
          )}
          <pre lang="fr">{record.text.trim() || '(vide)'}</pre>
          {review && (
            <>
              <p className="review-meta">
                {review.score !== null && <strong>{level ? `≈ NCLC ${level}` : 'Sous le NCLC 4'}</strong>}
                <span>
                  Corrigé le {dateText(review.reviewedAt)}
                  {review.reviewer ? ` par ${review.reviewer}` : ''}. Note indicative, pas un résultat officiel.
                </span>
              </p>
              {review.note && <p>{review.note}</p>}
              {review.errors.length > 0 && (
                <>
                  <h3>{count(review.errors.length, 'erreur', 'erreurs')}</h3>
                  <ul className="error-list">
                    {review.errors.map((error, i) => (
                      <ErrorRow key={i} error={error} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          <footer>
            <button type="button" className="link" onClick={onReview}>
              {review ? 'Refaire corriger' : 'Faire corriger'}
            </button>
            <button type="button" className="link" onClick={() => void copy(record.text, 'Texte copié')}>
              Copier le texte
            </button>
            <ConfirmButton
              label="Supprimer"
              question="Supprimer définitivement ?"
              confirmLabel="Supprimer"
              onConfirm={() => toast(store.deleteText(record.id) ? 'Texte supprimé' : STORAGE_FAILED)}
            />
          </footer>
        </div>
      )}
    </li>
  );
}
