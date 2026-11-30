import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Syntactic dependency guard, not a sandbox or proof against arbitrary aliasing.
const forbiddenGlobals = new Set([
  'fetch', 'XMLHttpRequest', 'WebSocket', 'indexedDB', 'localStorage',
  'sessionStorage', 'setTimeout', 'setInterval', 'requestAnimationFrame',
]);
const forbiddenMembers = new Set([
  'Math.random', 'Date.now', 'performance.now', 'crypto.getRandomValues',
  'crypto.randomUUID', 'process.hrtime', 'process.uptime',
]);
const forbiddenModule = /^(?:node:|react(?:-dom)?(?:\/|$)|fs(?:\/|$)|http[s]?(?:\/|$)|timers(?:\/|$))|(?:^|\/)(?:browser|storage|indexeddb)(?:\/|$)/i;

function staticName(node) {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isParenthesizedExpression(node)) return staticName(node.expression);
  if (ts.isPropertyAccessExpression(node)) {
    const base = staticName(node.expression);
    return base ? base + '.' + node.name.text : null;
  }
  if (ts.isElementAccessExpression(node) &&
      ts.isStringLiteralLike(node.argumentExpression)) {
    const base = staticName(node.expression);
    return base ? base + '.' + node.argumentExpression.text : null;
  }
  return null;
}

function unqualify(name) {
  return name?.replace(/^(?:globalThis|window|self)\./, '');
}

function inspect(text, filename) {
  const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true);
  const violations = [];
  function reject(node, reason) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    violations.push(filename + ':' + (line + 1) + ': ' + reason);
  }
  function module(node, specifier) {
    if (!specifier || !ts.isStringLiteralLike(specifier)) {
      reject(node, 'unresolved dynamic module dependency');
    } else if (forbiddenModule.test(specifier.text)) {
      reject(node, 'forbidden domain dependency ' + specifier.text);
    }
  }
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier) module(node, node.moduleSpecifier);
    if (ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference)) {
      module(node, node.moduleReference.expression);
    }
    if (ts.isCallExpression(node)) {
      const target = unqualify(staticName(node.expression));
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          target === 'require') module(node, node.arguments[0]);
      if (target === 'Date') reject(node, 'wall-clock Date()');
      if (forbiddenGlobals.has(target) || forbiddenMembers.has(target)) {
        reject(node, 'forbidden domain call ' + target);
      }
    }
    if (ts.isNewExpression(node)) {
      const target = unqualify(staticName(node.expression));
      if (target === 'Date' && !node.arguments?.length) {
        reject(node, 'wall-clock new Date()');
      }
      if (forbiddenGlobals.has(target)) {
        reject(node, 'forbidden domain constructor ' + target);
      }
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const name = staticName(node);
      const target = unqualify(name);
      if (forbiddenMembers.has(target) ||
          (name !== target && forbiddenGlobals.has(target))) {
        reject(node, 'forbidden domain member ' + target);
      }
    }
    if (ts.isIdentifier(node) &&
        ['indexedDB', 'localStorage', 'sessionStorage'].includes(node.text) &&
        !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) {
      reject(node, 'direct storage reference ' + node.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return violations;
}

function walk(root) {
  return readdirSync(root, { withFileTypes: true })
    .flatMap(entry => {
      const path = join(root, entry.name);
      return entry.isDirectory() ? walk(path) :
        entry.isFile() && /\.[cm]?tsx?$/.test(entry.name) ? [path] : [];
    }).sort();
}

test('domain purity guard detects forbidden imports, IO, wall-clock and unseeded draws', () => {
  for (const bad of [
    "import React from 'react';", "import '../browser/journal.js';",
    "export { readFile } from 'node:fs';", "import(variable);",
    "fetch('/data');", "globalThis['fetch']('/data');",
    "new Date();", "Date(1);", "const now = Date.now;",
    "performance.now();", "const random = Math['random'];",
    "localStorage.getItem('save');", "globalThis.indexedDB.open('db');",
    "crypto.getRandomValues(bytes);", "setTimeout(fn, 0);",
  ]) assert.ok(inspect(bad, 'bad.ts').length, bad);
  const good = "import { SeededRng } from './rng.js';\n" +
    "// Math.random() is forbidden.\n" +
    "const fixed = new Date(0); const rng = new SeededRng(1);";
  assert.deepEqual(inspect(good, 'good.ts'), []);
});

test('all tracked domain core TypeScript sources exclude direct forbidden dependencies', () => {
  const root = fileURLToPath(new URL('../src/core/', import.meta.url));
  const files = walk(root);
  assert.ok(files.length > 0, 'domain source inventory is empty');
  const violations = files.flatMap(file =>
    inspect(readFileSync(file, 'utf8'), relative(root, file)));
  assert.deepEqual(violations, [], 'domain purity violations:\n' + violations.join('\n'));
  console.log('M1_DOMAIN_PURITY', JSON.stringify({ files: files.length, violations: 0 }));
});
