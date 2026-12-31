import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countWords, wordState } from '../src/domain/words.ts';

test('a word is anything between two spaces', () => {
  assert.equal(countWords('Un bon sujet'), 3);
  assert.equal(countWords("C'est-à-dire"), 1);
  assert.equal(countWords("  l'ami   d'hier\n\nest là ! "), 5);
  assert.equal(countWords(''), 0);
});

test('word state follows the official limits', () => {
  assert.deepEqual(
    [59, 60, 120, 121].map((n) => wordState(n, 'T1')),
    ['under', 'ok', 'ok', 'over'],
  );
  assert.deepEqual([wordState(150, 'T2'), wordState(151, 'T2'), wordState(180, 'T3')], ['ok', 'over', 'ok']);
});
