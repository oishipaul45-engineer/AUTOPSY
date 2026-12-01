import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import ts from 'typescript';

const source = (await readFile(new URL('../src/services/accounts.ts', import.meta.url), 'utf8'))
  .replace('import.meta.env.VITE_API_URL', 'undefined');
const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}}).outputText;
const accounts = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
Object.defineProperty(globalThis, 'crypto', {value: webcrypto, configurable: true});

function browser(origin = 'http://localhost:5173') {
  const storage = new Map();
  const locations = [];
  globalThis.sessionStorage = {
    setItem: (key, value) => storage.set(key, value),
    getItem: key => storage.get(key) ?? null,
    removeItem: key => storage.delete(key)
  };
  globalThis.window = { location: {origin, assign: url => locations.push(url)} };
  globalThis.fetch = async () => ({ok: true, json: async () => ({frontend_url: 'http://localhost:5173'})});
  return {storage, locations};
}

test('button creates and stores the verifier before opening the start URL', async () => {
  const {storage, locations} = browser();
  await accounts.startGithubLogin();
  const verifier = storage.get('autopsy-github-verifier');
  assert.match(verifier, /^[0-9a-f]{64}$/);
  assert.equal(locations.length, 1);
  const url = new URL(locations[0]);
  const hash = Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('hex');
  assert.equal(url.origin, 'http://127.0.0.1:8002');
  assert.equal(url.pathname, '/api/accounts/github/start');
  assert.equal(url.searchParams.get('binding'), hash);
});

test('alternate loopback origin returns to canonical frontend before creating a verifier', async () => {
  const {storage, locations} = browser('http://127.0.0.1:5173');
  await accounts.startGithubLogin();
  assert.equal(storage.size, 0);
  assert.equal(locations[0], 'http://localhost:5173/?github_start=1');
});

test('configuration failure never redirects with an uninitialized binding', async () => {
  const {storage, locations} = browser();
  globalThis.fetch = async () => ({ok: false});
  await assert.rejects(accounts.startGithubLogin());
  assert.equal(storage.size, 0);
  assert.deepEqual(locations, []);
});
