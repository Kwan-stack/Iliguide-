import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/dutyStatus.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { dutyWindowStatus, nextUpcomingDuty, cancelledUpcomingDuties } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('duty status follows the assigned shift window, not the assignment date alone', () => {
  const start = Date.parse('2026-11-23T07:00:00+08:00');
  const end = Date.parse('2026-11-23T17:00:00+08:00');
  assert.equal(dutyWindowStatus(new Date(start).toISOString(), new Date(end).toISOString(), start - 1), 'Scheduled Today');
  assert.equal(dutyWindowStatus(new Date(start).toISOString(), new Date(end).toISOString(), start), 'On Duty');
  assert.equal(dutyWindowStatus(new Date(start).toISOString(), new Date(end).toISOString(), end), 'Completed');
});

test('a duty on a later date is not called Scheduled Today', () => {
  const start = Date.parse('2026-11-25T07:00:00+08:00');
  const end = Date.parse('2026-11-25T17:00:00+08:00');
  const now = Date.parse('2026-11-23T09:00:00+08:00');
  assert.equal(dutyWindowStatus(new Date(start).toISOString(), new Date(end).toISOString(), now), 'Scheduled');
});

test('next duty skips cancelled and past duties; cancelled upcoming duties are listed', () => {
  const now = Date.parse('2026-11-23T18:00:00+08:00');
  const d = (day, status) => ({ status, shift_start_at: `2026-11-${day}T07:00:00+08:00`, shift_end_at: `2026-11-${day}T17:00:00+08:00` });
  const list = [d('23', 'completed'), d('24', 'cancelled'), d('26', 'scheduled'), d('25', 'scheduled')];
  assert.equal(nextUpcomingDuty(list, now).shift_start_at, '2026-11-25T07:00:00+08:00');
  assert.equal(nextUpcomingDuty([d('23', 'completed')], now), null);
  assert.equal(cancelledUpcomingDuties(list, now).length, 1);
});
