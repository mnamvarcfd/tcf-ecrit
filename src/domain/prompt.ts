import { minutesText } from './format.ts';
import { ERROR_KINDS, TASK_LABEL, type TextRecord, type WritingTask } from './types.ts';

/**
 * The review request: the same text is copied for a chat assistant and sent through the API.
 * The answer is parsed by `parseReviews`.
 */
export function reviewPrompt(texts: TextRecord[], tasks: WritingTask[]): string {
  const lines = [
    'Corrige mes textes d’expression écrite du TCF Canada. Je les ai écrits sans aide, en temps limité, sans dictionnaire ni correcteur.',
    'Note chaque texte séparément sur l’échelle du TCF, de 0 à 20, selon trois critères : compétence linguistique (lexique, grammaire, orthographe, complexité des phrases), compétence pragmatique (cohérence, développement du sujet) et adéquation à la situation et à la consigne.',
    'Tiens compte de la limite de mots : à l’examen, un texte hors limite ou hors sujet peut recevoir « A1 non atteint ».',
    '',
  ];
  for (const t of texts) {
    const task = t.task ?? tasks.find((x) => x.id === t.taskId);
    lines.push(`=== textId: ${t.id} · ${TASK_LABEL[t.type]} ===`);
    lines.push(`Consigne : ${task?.prompt ?? '(consigne absente de la banque)'}`);
    task?.documents.forEach((d, i) => {
      lines.push(`Document ${i + 1} : ${d}`);
    });
    const limit = task ? `${task.minWords}–${task.maxWords}` : '?';
    const recommended = t.recommendedSeconds ? ` pour ${minutesText(t.recommendedSeconds)} conseillées` : '';
    const timedOut = t.timedOut ? ' Temps écoulé, texte rendu automatiquement.' : '';
    lines.push(`Limite : ${limit} mots. Écrit : ${t.words}. Temps passé : ${minutesText(t.spentSeconds)}${recommended}.${timedOut}`);
    lines.push('Texte :', t.text.trim() || '(vide : tâche non faite)', '');
  }
  const example = {
    reviews: [
      {
        textId: texts[0]?.id ?? 'w-…-1',
        score: 9,
        note: 'Deux ou trois phrases : ce qui est réussi, ce qui a fait baisser la note, si la consigne est respectée.',
        errors: [{ kind: 'grammaire', wrong: "je n'ai pas une voiture", right: "je n'ai pas de voiture", rule: 'Après une négation, un/une/des devient de.' }],
      },
    ],
  };
  lines.push(
    'Réponds par un seul bloc JSON selon ce modèle, sans texte autour :',
    '',
    '```json',
    JSON.stringify(example, null, 2),
    '```',
    '',
    'Règles :',
    '- Une entrée pour chaque textId ci-dessus ; recopie le textId exactement.',
    '- score : un nombre de 0 à 20. Si le texte est vide, score 0 et la raison dans note.',
    '- errors : toutes les erreurs du texte, chacune dans une entrée séparée. wrong : le fragment mot pour mot, tel que je l’ai écrit. right : la forme correcte. rule : la règle en une phrase, en français simple.',
    `- errors.kind : ${ERROR_KINDS.join(', ')}, ou null si rien ne convient.`,
    '- Ne gonfle pas la note et ne réécris pas le texte à ma place.',
  );
  return lines.join('\n');
}
