import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/exportLabels.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { checkInStatusLabel, reportCsvRows } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('check-in status is readable in exports', () => {
  assert.equal(checkInStatusLabel('checked_out'), 'Checked out');
  assert.equal(checkInStatusLabel('not_checked_in'), 'Not checked in');
  assert.equal(checkInStatusLabel(null), '');
});

test('report export has readable headers and no site UUID', () => {
  const rows = reportCsvRows([{ site_id: 'uuid-1', report_date: '2026-12-01', visitor_count: 4, online_count: 1, walk_in_count: 2 }], false, () => 'Tinago Falls');
  assert.deepEqual(Object.keys(rows[0]), ['Date', 'Destination', 'Visitors', 'Online bookings', 'Walk-ins']);
  assert.equal(rows[0].Destination, 'Tinago Falls');
  const gk = reportCsvRows([{ site_id: 'uuid-1', report_date: '2026-12-01', booking_count: 3, expired_booking_count: 2 }], true, () => 'Tinago Falls');
  assert.equal(gk[0].Expired, 2);
  assert.ok(!Object.keys(gk[0]).includes('site_id'));
});
