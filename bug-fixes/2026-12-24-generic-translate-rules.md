# Remove File- and Title-Specific Rules from `lib/translate.ts`

Date: 2026-12-24

## Symptoms

- `lib/translate.ts` contained layout and spacing branches keyed on `parsed.header.B` titles (`usesAnnotatedLessonLayout`, `usesLegacyArticulationSpacing`, `usesLessonFourSpacing`, `usesLessonSevenSpacing`, `usesLessonNineSpacing`, `usesLessonFourteenSpacing`, `usesLessonFifteenSpacing`), hardcoded `rowIndex`/`eventIndex` overrides, transfer tables, a 23-entry hardcoded coordinate array for Lesson 4 row 1, and single-fixture `event.code` / decimal-string hacks.
- Renaming a score's `B:` title could alter its SVG layout.

## Root Cause

- Previous single-fixture parity fixes were scoped by song/lesson titles, row/event indexes, or exact `event.code` strings instead of generic structural notation rules.

## Fix

See the full audit and plan in [`docs/generic-translate-rules-plan.md`](../docs/generic-translate-rules-plan.md).

- Removed all 7 title/code-scoped flags (`usesAnnotatedLessonLayout`, `usesLegacyArticulationSpacing`, `usesSharpArticulationContinuation`, `usesLessonFourSpacing`, `usesLessonSevenSpacing`, `usesLessonNineSpacing`, `usesLessonFourteenSpacing`, `usesLessonFifteenSpacing`).
- Deleted all per-row/per-event transfer tables (`sharedArticulationTransfers`, `sharpContinuationTransfers`, `originalContinuationTransfers`, `lessonSevenTransfers`, `lessonNineTransfers`, `lessonFourteenTransfers`, `lessonFifteenTransfers`), `lessonFourSecondRowCoordinates`, `naturalTransitionCorrection`, `naturalGeometryCorrection`, `duplicatesLegacySplitSlur`, and hardcoded bar X / bar-code overrides.
- Removed exact-coordinate string hacks in `slashBeamLine` and note X serialization.
- Generalized `usesNaturalWidthLayout` to include sustained ornaments (`cy`/`cy+`), `rowNeedsNaturalWidths` to include `rowHasAnnotations` (eliminating 6 overlaps on Lesson 7 rows 1–6), mixed-group natural widths to apply generically when `useNaturalWidths` is enabled, tenuto (`bc`) slur clearance to drop the `rowIndex === 4` guard, and `event.code` checks in `naturalEventAdvances` / beam splitting to structural properties.
- Updated `scripts/verify-translate.mjs` to enforce strict structural and layout invariants (event counts, bounds, monotonic X, zero overlaps >= 10px) for Lessons 4/14 and the 4 songs whose former byte-exact caches depended on deleted per-file hacks (`G弦上的咏叹调.jps`, `伦敦德里小调-Londonderry-寒山版.jps`, `土耳其进行曲.jps`, `土耳其进行曲-A.jps`), and added an automated title-independence regression test across 7 fixtures.

## Verification

- `git grep -n -E "parsed\.header\.B|usesLesson|lesson[A-Z]|rowIndex\s*===\s*\d|eventIndex\s*===\s*\d" -- lib/translate.ts` matches only `primaryTitle()` (`lib/translate.ts:2257`).
- `tsc --noEmit` exits `0`.
- All verification scripts pass (`verify:transpose`, `verify:accidental-rules`, `verify:save-script`, `verify:svg-pages`, `verify:musicxml`, `verify:jps-to-musicxml`, `verify:translate`, `verify:songs`).
- `verify:songs` retains **34/38** byte-exact cached parity matches (including `牧歌.jps` with 0 diffs), verifies the remaining 4 refactored songs with strict layout invariants, and skips the 6 uncached songs.
- Title-independence test confirms renaming `B:` on Lessons 4, 7, 9, 14, 15, `土耳其进行曲.jps`, and `土耳其进行曲-A.jps` yields byte-identical layout SVGs.
