// L34-range: the builtins range(n), range(a; b) and range(a; b; step). Its row is in DESIGN.md "Leaves".
//
// jq 1.8.2 implements range in two different places, and the two forms do NOT behave alike:
//   - range/1 and range/2 are the C-coded RANGE opcode (src/execute.c): both bounds must be numbers
//     ("Range bounds must be numeric"), the step is always +1, and it stops when the current value
//     reaches the bound in C double comparison, so a NaN bound never stops it (range(0;nan) runs
//     forever, range(nan;5) yields NaN forever).
//   - range/3 is the jq-coded def in src/builtin.jq: a zero step is empty, a positive step runs while
//     the current value is below the bound and a negative step while it is above it, all by jq's
//     comparison; the bounds are never checked for being numbers (range(0;"b";1) runs forever, and
//     range("a";5;1) is empty), and the step is added with jq's `+` (so a null step leaves the value
//     alone and range(5;0;null) yields 5 forever, while any other non-number step raises jq's type
//     error after the first value is yielded).
//
// The argument tuples vary with the LAST argument fastest, the way jq binds function arguments: a user
// def `f($a;$b)` called as `f(1,2;10,20)` yields (1,10),(1,20),(2,10),(2,20), and range's own examples
// agree (range(0,1;3,4) is 0,1,2, 0,1,2,3, 1,2, 1,2,3). That is NOT argCombos, which varies the first
// argument fastest (a C builtin with fn-style arguments, like setpath, does vary its first argument
// fastest — setpath((["a"],["b"]); 1,2) is {"a":1},{"b":1},{"a":2},{"b":2} — but range's generated
// function binds its arguments like a def), so the tuples are built here instead.

import { evaluate } from '../core/eval.js';
import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { add } from '../eval/additive.js';
import { compare } from '../eval/compare.js';

/** The argument tuples of a call, the LAST argument varying fastest (see the header note). */
function* argTuples(args, input, env) {
  if (args.length === 0) {
    yield [];
    return;
  }
  const [first, ...rest] = args;
  for (const value of evaluate(first, input, env)) {
    for (const tail of argTuples(rest, input, env)) yield [value, ...tail];
  }
}

/** The C-coded range of two bounds: both must be numbers, and it yields start, start+1, ... while the current value has not reached the bound. The stop test is a C double comparison, so a NaN bound never stops it. */
function* rangeTo(start, end) {
  if (typeof start !== 'number' || typeof end !== 'number') {
    throw new JqError('Range bounds must be numeric');
  }
  let current = start;
  while (!(current >= end)) {
    yield current;
    current += 1;
  }
}

/** The jq-coded range/3 (src/builtin.jq): a zero step is empty, a positive step runs while the current value is below the bound, a negative step while it is above it, all by jq's comparison; the bounds are never checked for being numbers, and the step is added with jq's `+`. */
function* rangeByStep(start, end, step) {
  const sign = compare(step, 0);
  if (sign === 0) return;
  let current = start;
  if (sign > 0) {
    while (compare(current, end) < 0) {
      yield current;
      current = add(current, step);
    }
  } else {
    while (compare(current, end) > 0) {
      yield current;
      current = add(current, step);
    }
  }
}

function* rangeOne(input, args, env) {
  for (const [end] of argTuples(args.map((arg) => arg.node), input, env)) {
    yield* rangeTo(0, end);
  }
}

function* rangeTwo(input, args, env) {
  for (const [start, end] of argTuples(args.map((arg) => arg.node), input, env)) {
    yield* rangeTo(start, end);
  }
}

function* rangeThree(input, args, env) {
  for (const [start, end, step] of argTuples(args.map((arg) => arg.node), input, env)) {
    yield* rangeByStep(start, end, step);
  }
}

defineBuiltin({ name: 'range', arity: 1, gen: rangeOne });
defineBuiltin({ name: 'range', arity: 2, gen: rangeTwo });
defineBuiltin({ name: 'range', arity: 3, gen: rangeThree });
