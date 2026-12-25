# Renamed Song References and Regression Test Paths

Date: 2026-12-24

## Symptoms

- `pnpm run verify:songs` reported 38 missing oracle caches after 34 `.jps` files in `public/songs/` were renamed on `dev-rename-file-2027-01-gravity`.
- `pnpm run verify:jps-to-musicxml` failed with `ENOENT` on `public/100首练习/0010-半山听雨.jps`.
- Comments in `lib/translate.ts` and usage examples in `README.md`, `zhipu-transpose/README.md`, and `scripts/zhipu-transpose.py` still pointed to the old song filenames.

## Root Cause

- The corresponding cached oracle SVGs under `oracle-cache/songs/` were not renamed alongside `public/songs/`.
- `scripts/verify-jps-to-musicxml.mjs` still referenced `0010-半山听雨.jps` after it was renamed to `0010-半山听雨-杨青-固定调.jps` in commit `919b9e9`.
- Fixture-name comments and CLI examples were left pointing to the previous filenames.

## Fix

- Renamed the 33 matching oracle cache SVGs under `oracle-cache/songs/` (32 `.jps.svg` files plus `sandu-mojin.svg` -> `三度模进练习.svg` so content-identical alias lookup continues to prefer `oracle-cache/jps-files/example-002-sandumojin.jps.svg`).
- Updated `scripts/verify-jps-to-musicxml.mjs` to load `public/100首练习/0010-半山听雨-杨青-固定调.jps`.
- Updated renamed song filename references in `lib/translate.ts` comments (without changing runtime logic or the `bug-fixes/` path citation), `README.md`, `zhipu-transpose/README.md`, and `scripts/zhipu-transpose.py` comments.

## Verification

- `verify:jps-to-musicxml`: passed.
- `verify:transpose`, `verify:accidental-rules`, `verify:save-script`, `verify:svg-pages`, `verify:musicxml`: passed.
- `parity:translate 伦敦德里小调.jps`: resolves cache cleanly (`localTitle` and `oracleTitle` both `伦敦德里小调`; `equal: false` only because `check-jianpu-parity.mjs` compares raw unnormalized bytes while `verify:songs` normalizes line endings and reports it as a parity match).
- `verify:songs`: missing caches dropped from 38 to 6 (31 parity matches, 7 pre-existing mismatches, 6 songs with no oracle cache). Pre-existing mismatches in `verify:songs` (`G弦上的咏叹调.jps`, `hejiayi-六月船歌-barcarolle.jps`, `三度模进练习.jps`, `小夜曲-海顿-Haydn-Serenade-AlternativeKey.jps`, `小夜曲-海顿Haydn-Serenade-Original.jps`, `音节练习-模进-倒扣.jps`, `鸿雁.jps`, and `abc-examples` join markers) and `verify:translate` (`0/4` matched) are unrelated to file renames and remain out of scope.
