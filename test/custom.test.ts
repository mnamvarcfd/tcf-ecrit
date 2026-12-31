import assert from 'node:assert/strict';
import { test } from 'node:test';
import { taskOf } from '../src/domain/bank.ts';
import { customTask } from '../src/domain/custom.ts';
import { reviewPrompt } from '../src/domain/prompt.ts';
import { finishDraft, newDraft, setText } from '../src/domain/session.ts';
import { parseTexts } from '../src/domain/validate.ts';

const T3 = 'Tâche 3 :\r\nLe télétravail\r\n\r\nDocument 1 :\r\nC’est pratique.\r\nOn gagne du temps.\r\nDocument n° 2 : On se sent seul.';

test('a pasted topic loses its heading and gets the official limits', () => {
  const task = customTask('T1', '  TACHE 1 : Écrivez à un ami.\nDonnez des détails.', 'x');
  assert.equal(task?.prompt, 'Écrivez à un ami.\nDonnez des détails.');
  assert.equal(task?.title, 'Écrivez à un ami.');
  assert.deepEqual([task?.minWords, task?.maxWords, task?.minutes], [60, 120, 10]);
  assert.equal(customTask('T2', ' \n Tâche 2 : ', 'x'), null);
});

test('Tâche 3 is split into its two documents', () => {
  const task = customTask('T3', T3, 'x');
  assert.deepEqual(task?.documents, ['C’est pratique.\nOn gagne du temps.', 'On se sent seul.']);
  assert.match(task?.prompt ?? '', /^Le télétravail\n\nComparez .*40 à 60 mots.*80 à 120 mots/);
  assert.equal(customTask('T3', 'Comparez en 40 à 60 mots.', 'x')?.prompt, 'Comparez en 40 à 60 mots.');
  assert.deepEqual(customTask('T3', 'Sans marqueur', 'x')?.documents, []);
});

test('a pasted topic follows the text through saving, export and review', () => {
  const task = customTask('T3', T3, 'perso-1-t3');
  assert.ok(task);
  const draft = setText(newDraft('single', [task], new Date('2026-01-05T10:00:00Z')), 'Mon texte');
  assert.equal(taskOf(draft.parts[0]), task);
  const records = finishDraft(draft, [task], Date.parse('2026-01-05T10:05:00Z'), false);
  const { texts, problems } = parseTexts(JSON.parse(JSON.stringify({ texts: records })));
  assert.deepEqual(problems, []);
  assert.deepEqual(texts, records);
  const prompt = reviewPrompt(texts, []);
  assert.match(prompt, /Consigne : Le télétravail/);
  assert.match(prompt, /Document 2 : On se sent seul\./);
  assert.match(prompt, /Limite : 120–180 mots/);
});
