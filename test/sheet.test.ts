import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editPart, emptySheet, parseSheet, secondsLeft } from '../src/domain/sheet.ts';

test('an edit only touches the open task', () => {
  const sheet = editPart({ ...emptySheet(), active: 'T2' }, { question: 'Q', text: 'R' });
  assert.deepEqual(sheet.parts.T2, { question: 'Q', text: 'R' });
  assert.deepEqual(sheet.parts.T1, { question: '', text: '' });
  assert.deepEqual(parseSheet(JSON.parse(JSON.stringify(sheet))), sheet);
});

test('a damaged sheet keeps what can be read', () => {
  assert.deepEqual(parseSheet(null), emptySheet());
  const sheet = parseSheet({ active: 'T9', startedAt: 'x', parts: { T1: null, T3: { question: 4, text: 'gardé' } } });
  assert.deepEqual([sheet.active, sheet.startedAt, sheet.parts.T3], ['T1', null, { question: '', text: 'gardé' }]);
});

test('the clock counts down from 60 minutes and stops at zero', () => {
  const start = '2026-01-05T10:00:00Z';
  const at = (min: number) => secondsLeft({ ...emptySheet(), startedAt: start }, Date.parse(start) + min * 60_000);
  assert.deepEqual([secondsLeft(emptySheet(), 0), at(0), at(15), at(90)], [3600, 3600, 2700, 0]);
});
