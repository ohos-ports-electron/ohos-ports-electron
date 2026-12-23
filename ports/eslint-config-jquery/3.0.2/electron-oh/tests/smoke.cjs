'use strict';
// Host-safe eslint-config-jquery regression: installs the exact frozen candidate next to the ESLint
// release used on the device and asserts package identity plus real lint results through `extends`.
// This is NOT device evidence (the device runs the same kind of checks on OpenHarmony).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');

const req = createRequire(path.join(process.cwd(), 'package.json'));
const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/eslint-config-jquery/package.json'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
assert.equal(pkgJson.name, '@ohos-ports-electron/eslint-config-jquery');
assert.equal(pkgJson.version, '3.0.2-electron-oh.0');

const config = req('@ohos-ports-electron/eslint-config-jquery');
assert.deepEqual(Object.keys(config), ['rules']);
const severities = Object.values(config.rules).map((value) => (Array.isArray(value) ? value[0] : value));
assert.ok(severities.length >= 40 && severities.every((severity) => severity === 'error' || severity === 2), 'every rule is an error');

const { ESLint } = req('eslint');
const tmp = fs.mkdtempSync(path.join(process.cwd(), 'eslint-config-jquery-smoke-'));
const lint = (sample, viaExtends) => {
  const eslint = new ESLint({ cwd: tmp, useEslintrc: false, resolvePluginsRelativeTo: tmp,
    overrideConfig: viaExtends ? { extends: ['@ohos-ports-electron/eslint-config-jquery'], parserOptions: { ecmaVersion: 2021 } } : { ...config, parserOptions: { ecmaVersion: 2021 } } });
  return eslint.lintText(sample, { filePath: path.join(tmp, 'sample.js') }).then((results) => results[0].messages);
};

(async () => {
  const viaExtends = await lint("var a = 'x';\n", true);
  assert.ok(viaExtends.some((m) => m.ruleId === 'quotes' && m.message === 'Strings must use doublequote.'), 'extends: quotes is reported');
  const undef = await lint('module.exports = 1;\n', true);
  assert.ok(undef.some((m) => m.ruleId === 'no-undef' && m.message === "'module' is not defined."), 'extends: no-undef is reported');

  const direct = await lint('if ( !a in b ) {\n}\n', false);
  assert.ok(direct.some((m) => m.ruleId === 'no-negated-in-lhs' && m.message === "The 'in' expression's left operand is negated."), 'rules: no-negated-in-lhs is reported');
  const cond = await lint('var a;\nif ( a = 2 ) {\n}\n', false);
  assert.ok(cond.some((m) => m.ruleId === 'no-cond-assign' && m.message === 'Expected a conditional expression and instead saw an assignment.'), 'rules: no-cond-assign is reported');

  const clean = await lint('var a = "x";\n', true);
  assert.equal(clean.filter((m) => m.ruleId === 'quotes').length, 0, 'double-quoted string passes the quotes rule');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, eslint: req('eslint/package.json').version, cases: ['identity', 'rules-only-all-errors', 'extends-quotes', 'extends-no-undef', 'rules-no-negated-in-lhs', 'rules-no-cond-assign'] }));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
