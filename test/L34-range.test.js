// L34-range: range(n), range(a; b) and range(a; b; step), and the two different implementations jq 1.8.2
// gives them: range/1 and range/2 are the C-coded RANGE opcode (both bounds must be numbers, step +1,
// a NaN bound never stops it), range/3 is the jq-coded def (a zero step is empty, the bounds are never
// checked for being numbers, the step is added with jq's `+`).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);
// The outputs before a runtime error, then the error's value (what `try F catch .` sees).
const runFails = (filter, input) => {
  const out = [];
  const it = jq(filter, input);
  try {
    for (const value of it) out.push(value);
  } catch (e) {
    assert.equal(e.name, 'JqError');
    return [out, e.value];
  }
  throw new Error(`expected ${filter} to fail, got ${JSON.stringify(out)}`);
};

test('range/1 and range/2 count up by one', () => {
  assert.deepEqual(run('range(5)', null), [0, 1, 2, 3, 4]);
  assert.deepEqual(run('range(0)', null), []);
  assert.deepEqual(run('range(1)', null), [0]);
  assert.deepEqual(run('range(0;5)', null), [0, 1, 2, 3, 4]);
  assert.deepEqual(run('range(5;0)', null), []);
  assert.deepEqual(run('range(0;0)', null), []);
  assert.deepEqual(run('range(-3)', null), []);
  assert.deepEqual(run('range(0;-5)', null), []);
  assert.deepEqual(run('[range(0;10)]', null), [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
  assert.deepEqual(run('range(0;3) | . + 1', null), [1, 2, 3]);
  assert.deepEqual(run('range(0;3)', { a: 1 }), [0, 1, 2]);
});

test('range/2 floats are plain doubles, never truncated', () => {
  assert.deepEqual(run('range(1.9)', null), [0, 1]);
  assert.deepEqual(run('range(0.5)', null), [0]);
  assert.deepEqual(run('range(0;3.5)', null), [0, 1, 2, 3]);
  assert.deepEqual(run('[range(2.5;5.5)]', null), [[2.5, 3.5, 4.5]]);
});

test('range/2 bounds must be numeric, before anything is yielded', () => {
  fails('range("a")', null, 'Range bounds must be numeric');
  fails('range(null)', null, 'Range bounds must be numeric');
  fails('range(true)', null, 'Range bounds must be numeric');
  fails('range([1])', null, 'Range bounds must be numeric');
  fails('range({})', null, 'Range bounds must be numeric');
  fails('range(0;"b")', null, 'Range bounds must be numeric');
  fails('range("a";5)', null, 'Range bounds must be numeric');
  assert.deepEqual(runFails('range(0,"a";5)', null), [[0, 1, 2, 3, 4], 'Range bounds must be numeric']);
});

test('range/3 steps: zero is empty, floats accumulate as doubles', () => {
  assert.deepEqual(run('range(0;10;3)', null), [0, 3, 6, 9]);
  assert.deepEqual(run('range(10;0;-3)', null), [10, 7, 4, 1]);
  assert.deepEqual(run('range(0;5;10)', null), [0]);
  assert.deepEqual(run('range(0;5;0)', null), []);
  assert.deepEqual(run('range(0;5;-0)', null), []);
  assert.deepEqual(run('range(0;5;1.5)', null), [0, 1.5, 3, 4.5]);
  assert.deepEqual(run('range(3;0;-0.5)', null), [3, 2.5, 2, 1.5, 1, 0.5]);
  assert.deepEqual(run('range(0;5;0.5)', null), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5]);
  assert.deepEqual(run('range(0.5;2.5;0.5)', null), [0.5, 1, 1.5, 2]);
  assert.deepEqual(run('range(0.1;0.5;0.1)', null), [0.1, 0.2, 0.30000000000000004, 0.4]);
});

test('range/3 never checks the bounds for being numbers', () => {
  assert.deepEqual(run('range("a";5;1)', null), []);
  assert.deepEqual(run('range(0;"b";-1)', null), []);
  assert.deepEqual(runFails('range("a";5;-1)', null), [['a'], 'string ("a") and number (-1) cannot be added']);
  assert.deepEqual(runFails('range("a";"b";1)', null), [['a'], 'string ("a") and number (1) cannot be added']);
});

test('range/3 step errors come after the first value, by jq addition', () => {
  assert.deepEqual(runFails('range(0;5;"x")', null), [[0], 'number (0) and string ("x") cannot be added']);
  assert.deepEqual(runFails('range(0;5;[1])', null), [[0], 'number (0) and array ([1]) cannot be added']);
  assert.deepEqual(runFails('range(0;5;{})', null), [[0], 'number (0) and object ({}) cannot be added']);
  assert.deepEqual(runFails('range(5;0;false)', null), [[5], 'number (5) and boolean (false) cannot be added']);
  assert.deepEqual(runFails('range(5;0;true)', null), [[5], 'number (5) and boolean (true) cannot be added']);
  assert.deepEqual(run('range(5;0;"x")', null), []);
  assert.deepEqual(run('range(0;5;null)', null), []);
  assert.deepEqual(run('range(0;5;true)', null), []);
  assert.deepEqual(run('range(0;5;false)', null), []);
});

test('multi-output arguments multiply, first argument fastest', () => {
  assert.deepEqual(run('range(1,2)', null), [0, 0, 1]);
  assert.deepEqual(run('range(3,5)', null), [0, 1, 2, 0, 1, 2, 3, 4]);
  assert.deepEqual(run('[range(0,1;3,4)]', null), [[0, 1, 2, 0, 1, 2, 3, 1, 2, 1, 2, 3]]);
  assert.deepEqual(run('[range(0,1;4,5;1,2)]', null), [[0, 1, 2, 3, 0, 2, 0, 1, 2, 3, 4, 0, 2, 4, 1, 2, 3, 1, 3, 1, 2, 3, 4, 1, 3]]);
  assert.deepEqual(run('[range(0,1,2;4,3,2;2,3)]', null), [[0, 2, 0, 3, 0, 2, 0, 0, 0, 1, 3, 1, 1, 1, 1, 1, 2, 2, 2, 2]]);
  assert.deepEqual(run('range(empty;5)', null), []);
  assert.deepEqual(run('[range(0;2), range(10;12)]', null), [[0, 1, 10, 11]]);
});

test('composes with landed builtins', () => {
  assert.deepEqual(run('[range(0;10)] | length', null), [10]);
  assert.deepEqual(run('[range(0;5) | select(. > 2)]', null), [[3, 4]]);
  assert.deepEqual(run('reduce range(0;5) as $x (0; . + $x)', null), [10]);
  assert.deepEqual(run('[range(0;3) | . * 2]', null), [[0, 2, 4]]);
  assert.deepEqual(run('try range("a") catch .', null), ['Range bounds must be numeric']);
  assert.deepEqual(run('try (range(0;5;"x") | .) catch .', null), [0, 'number (0) and string ("x") cannot be added']);
});

test('a NaN bound never stops range/1 and range/2, and NaN is below every number in range/3', () => {
  // NaN has no literal in this build yet (L62-ieee's `nan` is still a stub), so NaN is made as
  // 1e999 - 1e999 (Infinity minus Infinity); the binary agrees on every case below.
  const take = (filter, n) => {
    const it = jq(filter, null);
    const out = [];
    for (let i = 0; i < n; i += 1) {
      const step = it.next();
      assert.equal(step.done, false);
      out.push(step.value);
    }
    return out;
  };
  assert.deepEqual(take('range(0;1e999 - 1e999)', 3), [0, 1, 2]);
  assert.deepEqual(take('range(1e999 - 1e999;5)', 3), [NaN, NaN, NaN]);
  assert.deepEqual(take('range(1e999 - 1e999;1e999 - 1e999)', 3), [NaN, NaN, NaN]);
  assert.deepEqual(take('range(5;1e999 - 1e999)', 3), [5, 6, 7]);
  assert.deepEqual(take('range(1e999 - 1e999)', 3), [0, 1, 2]);
  assert.deepEqual(run('range(0;1e999 - 1e999;1)', null), []);
  assert.deepEqual(run('range(1e999 - 1e999;5;-1)', null), []);
  assert.deepEqual(run('range(0;5;1e999 - 1e999)', null), []);
  assert.deepEqual(take('range(5;1e999 - 1e999;-1)', 3), [5, 4, 3]);
});

test('ranges are lazy: the first value of a huge range returns at once', () => {
  const it = jq('range(0;1000000000)', null);
  assert.equal(it.next().value, 0);
  const it2 = jq('range(0;1000000000;1)', null);
  assert.equal(it2.next().value, 0);
});
