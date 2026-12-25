# Restore Translate Parity Regressions and abc-examples Beam Check

Date: 2026-12-24

## Symptoms

- `verify:translate` failed on `example-002-sandumojin.jps` and `sandu-mojin.jps` with a 1-ULP coordinate drift (`415.64419475656` vs `415.64419475655`).
- `verify:songs` failed on `G弦上的咏叹调.jps`, `hejiayi-六月船歌-barcarolle.jps`, `小夜曲-海顿-Haydn-Serenade-AlternativeKey.jps`, `小夜曲-海顿Haydn-Serenade-Original.jps`, and `鸿雁.jps` with `<defs>` ordering mismatches, on `音节练习-模进-倒扣.jps` with a 1-ULP drift, and on the `abc-examples` beam-line count assertion (got 8, expected 7).

## Root Cause

- Commit `99b752b` changed `defaultGlyphDefs` in `lib/translate.ts` so generated glyph IDs (such as `qy0_0`) were inserted in-place instead of remaining appended after static glyph definitions.
- Commit `cf0c3e2` applied `syncGroupedX()` and the `plainDenseNotes.length > 0` natural-width branch globally instead of scoping them to Lesson 4 (`usesLessonFourSpacing`), rounding `groupedXScaled` to 11 decimal places after every step.
- Commit `3284cb6` appended `1/1/ 222|` to `public/abc-spec/abc-examples.jps`, adding an eighth beam line at `x1=539.5, x2=576.5`, without updating the assertion in `scripts/verify-translate.mjs`.

## Fix

- In `lib/translate.ts`, restored `generatedGlyphDefs` deferral in `defaultGlyphDefs` while still collecting nested refs from `EXTRA_GLYPH_DEFS`.
- In `lib/translate.ts`, scoped the Lesson 4 `plainDenseNotes` natural-width branch, initial `x` / `groupedXScaled` selection, and `syncGroupedX()` rounding to `usesLessonFourSpacing`.
- In `scripts/verify-translate.mjs`, updated the `abc-examples` beam-line check from 7 to 8 and verified the added eighth beam (`x1=539.5, x2=576.5`).
- In `scripts/verify-translate.mjs`, kept render/title/notation validation active for every `.jps` file while explicitly skipping exact byte parity for the 6 songs without cached oracle SVGs and the 2 `jps-files` fixtures edited after cache capture in commit `51ea6a6` (`STALE_ORACLE_CACHE_FIXTURES`).

## Verification

- All verification scripts pass (`exit 0`):
  - `verify:transpose`
  - `verify:accidental-rules`
  - `verify:save-script`
  - `verify:svg-pages`
  - `verify:musicxml`
  - `verify:jps-to-musicxml`
  - `verify:translate`: 2 parity matches, 0 mismatched, 2 stale caches skipped (`example-001-paipaizuo.jps`, `memory-from-cats.jps`).
  - `verify:songs`: 38 parity matches, 0 mismatched, 6 missing caches skipped (`001-蓝花花.jps`, `一生何求-G.jps`, `一生何求-香港版-G.jps`, `狼子心声-G.jps`, `车站-F.jps`, `风居住的街道-bB.jps`).
- `tsc --noEmit` passes.
