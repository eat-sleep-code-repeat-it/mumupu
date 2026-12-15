# Lesson 20 Final Row Width

## Symptoms

- The final score row in `20-第二十课移舌跳奏.jps` ended early in the local view, with its closing bar at x=553.

## Root Cause

- Dense rows were always assigned the compact layout, even when their measures extended past the compact layout's fixed closing-bar position.

## Fix

- Estimate the last note's position before choosing compact layout; rows that do not fit use the normal full-width layout.

## Verification

- A live Zhipu render places this row's final bar at x=923; the translator regression check asserts the same coordinate.
- The lesson-specific regression assertion passes, and `pnpm exec tsc --noEmit` passes.
- `pnpm run verify:translate` still reports the pre-existing parity mismatches for `example-001-paipaizuo.jps` and `memory-from-cats.jps`.
