import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function runWorker(target, { size = 224, n = 160, max = 1500, alpha = 0.105 } = {}) {
  let result;
  const self = { postMessage(message) {
    if (message.type === 'done' || message.type === 'error') result = message;
  } };
  const sandbox = vm.createContext({ self, Float32Array, Uint16Array, Math, Array });
  const worker = script.slice(script.indexOf('function generateWorker()'), script.indexOf('function cancelGeneration'));
  vm.runInContext(worker + ';generateWorker()', sandbox);
  self.onmessage({ data: { target, size, n, max, alpha } });
  assert.equal(result?.type, 'done', result?.message);
  return result;
}

test('standalone application script is valid JavaScript', () => {
  assert.doesNotThrow(() => new vm.Script(script));
});

test('generates a bounded continuous nail path and correct chord length', () => {
  const size = 224, n = 160, max = 1500;
  const target = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      target[y * size + x] = ((x - 112) ** 2 + (y - 112) ** 2 < 3400 && y > 65) ? .85 : .05;
    }
  }
  const { path, length } = runWorker(target, { size, n, max });
  assert.equal(path[0], 0);
  assert.ok(path.length > 100 && path.length <= max + 1);
  let expectedLength = 0;
  for (let i = 0; i < path.length; i++) {
    assert.ok(Number.isInteger(path[i]) && path[i] >= 0 && path[i] < n);
    if (i) {
      const gap = Math.min(Math.abs(path[i] - path[i - 1]), n - Math.abs(path[i] - path[i - 1]));
      assert.ok(gap >= Math.max(4, Math.round(n * .045)));
      expectedLength += Math.sin(Math.PI * gap / n);
    }
  }
  assert.ok(Math.abs(expectedLength - length) < 1e-8);
});

test('pure white target produces no unnecessary passes', () => {
  const { path, length } = runWorker(new Float32Array(224 * 224), { n: 80, max: 500 });
  assert.equal(path.length, 1);
  assert.equal(length, 0);
});
