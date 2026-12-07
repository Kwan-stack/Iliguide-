import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/walkInPayment.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { walkInPaymentLabel } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('walk-in payment label uses the payment row first', () => {
  assert.equal(walkInPaymentLabel({ provider: 'cash' }, 'onsite', true), 'Paid with cash');
  assert.equal(walkInPaymentLabel({ provider: 'manual', payment_application: 'gcash' }, 'online', true), 'Paid online through GCash');
  assert.equal(walkInPaymentLabel({ provider: 'manual', payment_application: 'maya' }, 'online', false), 'Online through Maya');
});

test('walk-in payment label falls back to the booking payment method instead of "not recorded"', () => {
  assert.equal(walkInPaymentLabel(undefined, 'onsite', true), 'Paid with cash');
  assert.equal(walkInPaymentLabel(null, 'online', true), 'Paid online (GCash or Maya)');
  assert.equal(walkInPaymentLabel(null, null, false), 'Payment method not recorded');
});
