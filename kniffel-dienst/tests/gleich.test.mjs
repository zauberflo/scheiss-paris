import test from 'node:test'; import a from 'node:assert/strict'; import fs from 'node:fs';
const r = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
test('Spielregeln in Sammlung und Dienst sind gleich', () => a.equal(r('kniffel/engine.js'), r('kniffel-dienst/public/engine.js')));
