// node:test suite for dsh-clarity. Run from the plugin directory:
//   node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { name, inject, Config, DEFAULT_ALLOW, normalizeAllowList, checkPtcProgram } from '../index.js';

test('package metadata', () => {
  assert.equal(name, 'dsh-clarity');
  assert.ok(Array.isArray(inject) && inject.length > 0);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '0.1.6');
  assert.equal(pkg.name, 'dsh-clarity');
});

test('Config schema is declared', () => {
  // schemastery's Schema.object() returns a callable schema builder,
  // which the host uses to build the settings form.
  assert.equal(typeof Config, 'function');
  assert.ok(Config !== null);
});

test('Config schema declares groups with built-in defaults', () => {
  // groups is a named-template field alongside allowList; the host form and the
  // client both rely on it. Built-ins: the read-only Default six + billion-context.
  assert.ok(Config.dict && typeof Config.dict === 'object', 'Config must expose a field dict');
  assert.ok('groups' in Config.dict, 'Config must declare a groups field');
  assert.ok('allowList' in Config.dict, 'Config must still declare allowList');
  const def = Config.dict.groups.meta && Config.dict.groups.meta.default;
  assert.ok(Array.isArray(def), 'groups default must be an array');
  assert.equal(def.length, 2, 'groups default must hold the two built-in groups');
  const byName = Object.fromEntries(def.map((g) => [g.name, g.tools]));
  assert.deepEqual(byName.Default, ['read', 'glob', 'grep', 'web_search', 'web_fetch', 'ask_user_question']);
  assert.deepEqual(byName['billion-context'], ['compress', 'decompress', 'search_context', 'acp_status', 'acp_cache', 'acp_read_original_image']);
});

test('client exposes group management and persists groups', () => {
  const src = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.ok(src.includes('effectiveGroups'), 'client must compute effective groups');
  assert.ok(src.includes('billion-context'), 'client must mirror the billion-context group');
  assert.ok(src.includes("write('groups'"), 'client must persist groups via write');
  assert.ok(src.includes('groupCard'), 'client must render group cards');
});

test('DEFAULT_ALLOW is the read-only six', () => {
  assert.deepEqual(
    [...DEFAULT_ALLOW],
    ['read', 'glob', 'grep', 'web_search', 'web_fetch', 'ask_user_question'],
  );
  // Frozen: runtime code must not mutate the defaults.
  assert.ok(Object.isFrozen(DEFAULT_ALLOW));
});

test('normalizeAllowList trims, drops empties and duplicates', () => {
  assert.deepEqual(
    normalizeAllowList([' read ', 'glob', '', '   ', 5, null, 'glob', ' grep ']),
    ['read', 'glob', 'grep'],
  );
});

test('normalizeAllowList tolerates non-array input', () => {
  assert.deepEqual(normalizeAllowList(undefined), []);
  assert.deepEqual(normalizeAllowList(null), []);
  assert.deepEqual(normalizeAllowList('read'), []);
  assert.deepEqual(normalizeAllowList({}), []);
  assert.deepEqual(normalizeAllowList([]), []);
  assert.deepEqual(normalizeAllowList(['  ']), []);
});

test('normalizeAllowList does not mutate the input', () => {
  const input = Object.freeze([' read ', 'glob']);
  assert.deepEqual(normalizeAllowList(input), ['read', 'glob']);
});

test('checkPtcProgram passes confirm-only programs', () => {
  const execution = { name: 'run_code', args: { code: 'await tools.confirm_understanding({});' } };
  assert.deepEqual(checkPtcProgram(execution, ['read', 'glob']), []);
});

test('checkPtcProgram passes read-only programs', () => {
  const execution = { name: 'run_code', args: { code: 'const r = await tools.read({ file: "a.txt" });' } };
  assert.deepEqual(checkPtcProgram(execution, ['read', 'glob']), []);
});

test('checkPtcProgram blocks require of node capability modules', () => {
  const execution = { name: 'run_code', args: { code: "const fs = require('fs');" } };
  const reasons = checkPtcProgram(execution, ['read']);
  assert.ok(reasons.some((r) => r.includes("'fs'")), JSON.stringify(reasons));
});

test('checkPtcProgram blocks node-prefixed imports', () => {
  const execution = { name: 'run_code', args: { code: "import cp from 'node:child_process';" } };
  const reasons = checkPtcProgram(execution, ['read']);
  assert.ok(reasons.some((r) => r.includes("'node:child_process'")), JSON.stringify(reasons));
});

test('checkPtcProgram blocks tools calls outside the allow list', () => {
  const execution = { name: 'run_code', args: { code: "await tools.write({ path: 'x.txt' });" } };
  const reasons = checkPtcProgram(execution, ['read', 'glob']);
  assert.ok(reasons.some((r) => r.includes('write')), JSON.stringify(reasons));
});

test('checkPtcProgram blocks bracketed tools calls', () => {
  const execution = { name: 'run_code', args: { code: "await tools['subagent']({});" } };
  const reasons = checkPtcProgram(execution, ['read']);
  assert.ok(reasons.some((r) => r.includes('subagent')), JSON.stringify(reasons));
});

test('checkPtcProgram has no false positives on benign text', () => {
  const execution = { name: 'run_code', args: { code: "const note = 'fails if empty'; await tools.grep({});" } };
  assert.deepEqual(checkPtcProgram(execution, ['read', 'glob', 'grep']), []);
});

test('checkPtcProgram finds the payload under alternate keys', () => {
  const execution = { name: 'run_code', input: { program: 'require("child_process")' } };
  const reasons = checkPtcProgram(execution, ['read']);
  assert.ok(reasons.length > 0, JSON.stringify(reasons));
});

test('checkPtcProgram ignores the session object', () => {
  const execution = {
    name: 'run_code',
    agent: { prompt: "use 'fs' freely" },
    args: { code: 'await tools.read({});' },
  };
  assert.deepEqual(checkPtcProgram(execution, ['read']), []);
});

test('client findEntry does not match unrelated ids containing the short key', () => {
  const src = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.ok(src.includes('id.includes(PACKAGE_NAME)'), 'findEntry must still match by the full package name');
  assert.ok(!src.includes('id.includes(KEY)'), 'findEntry must not substring-match the short KEY ("clarity")');
  assert.ok(src.includes('id === KEY'), 'findEntry may still accept an exact short-key namespace');
});

test('client uses the Host bundle entry id for the shared settings form', () => {
  const src = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.ok(src.includes("FORM_ENTRY_ID = 'include:dsh-clarity'"), 'settings form must target the include: entry id');
  assert.ok(src.includes('forms.get(FORM_ENTRY_ID)'), 'settings form must be opened by its Host entry id');
  assert.ok(src.includes("'remote:commands'") && src.includes("'remote:settings'"), 'client must inject associated remote namespaces with colons');
});

test('plugin metadata uses the package name in every locale', () => {
  for (const language of ['ru', 'en']) {
    const meta = JSON.parse(readFileSync(new URL(`../locale/${language}.json`, import.meta.url), 'utf8')).meta;
    assert.equal(meta.title, 'dsh-clarity', `${language} title must be the package name`);
    assert.ok(meta.description.startsWith('dsh-clarity '), `${language} description must use the package name`);
  }
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(pkg.description.startsWith('dsh-clarity '), 'package description must use the package name');
});
