# L34-range

`range(n)`, `range(a; b)` and `range(a; b; step)`. One file, `src/builtins/range.js`.

## Two implementations, not one

jq 1.8.2 implements range in two different places, and the two forms do not
behave alike:

- **range/1 and range/2 are the C-coded RANGE opcode** (`src/execute.c`).
  Both bounds must be numbers — anything else raises `Range bounds must be
  numeric` before anything is yielded — the step is always `+1`, and it stops
  when the current value reaches the bound in C double comparison. So a NaN
  bound never stops it: `range(0;nan)` runs forever, `range(nan;5)` yields
  NaN forever, and `range(5;nan)` yields `5, 6, 7, ...`.
- **range/3 is the jq-coded def** in `src/builtin.jq` (`if $by > 0 then
  $init|while(. < $upto; . + $by) elif $by < 0 then $init|while(. > $upto;
  . + $by) else empty end`). A zero step is empty — and because the step is
  checked before the bounds, `range("a";"b";0)` is empty, not an error. The
  bounds are never checked for being numbers: `range(0;"b";1)` runs forever
  (a number is below a string), and `range("a";5;1)` is empty. The step is
  added with jq's `+`, so a null step leaves the value alone
  (`range(5;0;null)` yields `5` forever) while any other non-number step
  raises jq's type error after the first value is yielded
  (`range(0;5;"x")` yields `0`, then raises
  `number (0) and string ("x") cannot be added`).

## The values

Floats are plain doubles, never truncated: `range(1.9)` is `0, 1`,
`range(0;3.5)` is `0, 1, 2, 3`, and `range(0.1;0.5;0.1)` accumulates as
doubles do (`0.1, 0.2, 0.30000000000000004, 0.4`). Multi-output arguments
multiply with the first argument fastest, the same as every value-taking
builtin: `range(1,2)` is `0, 0, 1`. Ranges are lazy generators: the first
value of `range(0;1000000000)` returns at once. Errors in an argument
propagate (`range(0;error)` raises it); `try`/`?` catch them as usual.
