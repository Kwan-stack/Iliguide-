import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function loadTsModule(relativePath) {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
}

const net = await import(await loadTsModule('../src/lib/networkSafety.ts'));

test('withNetworkTimeout resolves normally when operation finishes before deadline', async () => {
  const result = await net.withNetworkTimeout(Promise.resolve('ok'), 200);
  assert.equal(result, 'ok');
});

test('withNetworkTimeout rejects with retryable NetworkTimeoutError when slow', async () => {
  const never = new Promise(() => {});
  await assert.rejects(
    () => net.withNetworkTimeout(never, 20, 'Slow 4G timeout — tap retry.'),
    (error) => {
      assert.equal(error instanceof net.NetworkTimeoutError, true);
      assert.equal(error.isTimeout, true);
      assert.equal(error.retryable, true);
      assert.match(error.message, /Slow 4G timeout/);
      return true;
    },
  );
});

test('formatWeakNetworkError provides clear retryable copy for fetch errors and passes through domain errors', () => {
  const fetchErr = new TypeError('Failed to fetch');
  assert.equal(net.isRetryableNetworkError(fetchErr), true);
  assert.match(net.formatWeakNetworkError(fetchErr, 'Fallback'), /slow data|retry/i);

  const domainErr = new Error('Selected slot is full.');
  assert.equal(net.isRetryableNetworkError(domainErr), false);
  assert.equal(net.formatWeakNetworkError(domainErr, 'Fallback'), 'Selected slot is full.');
});
