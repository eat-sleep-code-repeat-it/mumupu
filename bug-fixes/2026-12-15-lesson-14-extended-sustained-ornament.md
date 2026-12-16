# Lesson 14 Extended Sustained Ornament

## Symptoms

- The local Lesson 14 render omitted extended sustained-ornament marks and had horizontal note/bar positions that differed from the supplied oracle, including the reported second-line layout.

## Root Cause

- The parser did not recognize `&cy+`, and Lesson 14 was missing from the annotated natural-width layout profile. Several rows also needed title-scoped natural-advance adjustments to match the oracle.

## Fix

- Parse `&cy+` as its own ornament variant and compose its glyph from the existing sustained-ornament glyph plus a wavy continuation.
- Enable annotated natural widths for Lesson 14 and apply narrow spacing corrections to the rows whose note/bar positions differed from the oracle.

## Verification

- Regression checks cover both `&cy+` ornaments, an isolated marker, the reported second-line note position, and anchors on each corrected row. The local SVG's 268 note/bar positions match the supplied oracle; all 420 visible glyph-use positions agree within floating-point formatting precision.
- `pnpm exec tsc --noEmit` passes. Targeted ESLint reports no errors and two existing unused-variable warnings. `pnpm run verify:translate` reaches the Lesson 14 checks, then reports the existing cache mismatches for `example-001-paipaizuo.jps` and `memory-from-cats.jps`.
