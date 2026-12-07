import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/pwdReviewNotice.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { pwdReviewNotice } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('no PWD claim means no notice', () => {
  assert.equal(pwdReviewNotice(undefined), null);
  assert.equal(pwdReviewNotice([]), null);
});

test('a rejected PWD ID shows the reason to the visitor (W22-G2)', () => {
  const notice = pwdReviewNotice([{ status: 'rejected', reason: 'ID is expired' }, { status: 'verified', reason: null }]);
  assert.equal(notice.tone, 'rejected');
  assert.match(notice.text, /not accepted/);
  assert.match(notice.text, /ID is expired/);
});

test('pending and verified states', () => {
  assert.equal(pwdReviewNotice([{ status: 'pending_verification', reason: null }]).tone, 'pending');
  assert.equal(pwdReviewNotice([{ status: 'verified', reason: null }]).tone, 'verified');
});
