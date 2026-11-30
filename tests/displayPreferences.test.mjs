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

const mod = await import(await loadTsModule('../src/lib/displayPreferences.ts'));

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

test('defaults to light theme, normal text size, and auto-detects navigator saveData', () => {
  const storage = createMemoryStorage();
  const prefsDefault = mod.readDisplayPreferences(storage, { connection: { saveData: false } });
  assert.deepEqual(prefsDefault, {
    theme: 'light',
    textSize: 'normal',
    dataSaver: false,
    dataSaverOverride: false,
  });

  const prefsSaveData = mod.readDisplayPreferences(storage, { connection: { saveData: true } });
  assert.equal(prefsSaveData.dataSaver, true);
  assert.equal(prefsSaveData.dataSaverOverride, false);
});

test('persists and restores dark theme, extra large text size, and explicit data saver override', () => {
  const storage = createMemoryStorage();
  const desired = {
    theme: 'dark',
    textSize: 'xlarge',
    dataSaver: false,
    dataSaverOverride: true,
  };
  mod.persistDisplayPreferences(desired, storage);

  const restored = mod.readDisplayPreferences(storage, { connection: { saveData: true } });
  assert.deepEqual(restored, desired);
});

test('applyDisplayPreferencesToDocument sets dark class, datasets, root font-size, and --text-scale', () => {
  const classes = new Set();
  const styles = new Map();
  const fakeRoot = {
    classList: {
      toggle: (name, force) => (force ? classes.add(name) : classes.delete(name)),
    },
    dataset: {},
    style: {
      fontSize: '',
      colorScheme: '',
      setProperty: (k, v) => styles.set(k, v),
    },
  };

  mod.applyDisplayPreferencesToDocument(
    { theme: 'dark', textSize: 'large', dataSaver: true, dataSaverOverride: true },
    fakeRoot,
  );
  assert.equal(classes.has('dark'), true);
  assert.equal(fakeRoot.dataset.theme, 'dark');
  assert.equal(fakeRoot.dataset.textSize, 'large');
  assert.equal(fakeRoot.dataset.saveData, 'true');
  assert.equal(fakeRoot.style.fontSize, '115%');
  assert.equal(styles.get('--text-scale'), '1.15');
  assert.equal(fakeRoot.style.colorScheme, 'dark');

  mod.applyDisplayPreferencesToDocument(
    { theme: 'light', textSize: 'xlarge', dataSaver: false, dataSaverOverride: true },
    fakeRoot,
  );
  assert.equal(classes.has('dark'), false);
  assert.equal(fakeRoot.style.fontSize, '125%');
  assert.equal(styles.get('--text-scale'), '1.25');
  assert.equal(fakeRoot.style.colorScheme, 'light');
});
