# Plan: Remove File-Specific Rules from `lib/translate.ts`

Date: 2026-12-24

## Goal

Eliminate rules in `lib/translate.ts` that branch on specific song/lesson titles (`parsed.header.B`), hardcoded row/event coordinates, or single-fixture `event.code` strings, replacing them with generic structural rules that behave identically regardless of file name or title.

## Complete Audit of File-Specific Rules

### 1. Title-Based Flags (`parsed.header.B`)

| Symbol | Location | Current Trigger | Purpose | Generic Replacement |
|---|---|---|---|---|
| `usesAnnotatedLessonLayout` | `lib/translate.ts:3206-3211` | `parsed.header.B` in `["第七课 F大调d小调", "第九课 D大调 b小调", "第十四课连音与断音", "第十五降E大调升c小调"]` | Forces `useNaturalWidths = true` | Move sustained-ornament (`cy`/`cy+`) detection into `usesNaturalWidthLayout(events)` (covers Lessons 14 & 15 generically; Lesson 9 already uses `[fenye]`). |
| `usesLegacyArticulationSpacing` | `lib/translate.ts:3214-3215` | `parsed.header.B === "土耳其进行曲" && events.some(e => e.articulations?.length)` | Enables articulation spacing overrides for `土耳其进行曲*.jps` | Replace with generic `usesFullArticulationSet` / `events.some(e => e.articulations?.length)` for legitimate musical rules (octave step, hairpin clearance); delete all per-row/per-event transfer tables and coordinate hacks. |
| `usesLessonSevenSpacing` | `lib/translate.ts:3216` | `parsed.header.B === "第七课 F大调d小调"` | Enables `lessonSevenTransfers` | Remove flag and transfer table; rely on generic `naturalEventAdvances`. |
| `usesLessonNineSpacing` | `lib/translate.ts:3217` | `parsed.header.B === "第九课 D大调 b小调"` | Enables `lessonNineTransfers` | Remove flag and transfer table; rely on generic `naturalEventAdvances`. |
| `usesLessonFourSpacing` | `lib/translate.ts:3218` | `parsed.header.B === "第四课 演奏升降半音"` | Enables `lessonFourSecondRowCoordinates` (23 hardcoded X values) and mixed-group natural widths | Remove title flag and hardcoded coordinate array; make mixed-group natural-width layout generic for any row with grouped + plain notes when `useNaturalWidths` is enabled (preserving `BigInt` precision without rounding `groupedXScaled`). |
| `usesLessonFourteenSpacing` | `lib/translate.ts:3219` | `parsed.header.B === "第十四课连音与断音"` | Enables `lessonFourteenTransfers` and row 7 / event 13 bar X override | Remove title flag, transfer table, and bar override; rely on generic `naturalEventAdvances` (using `cy`/`cy+` in `usesNaturalWidthLayout`). |
| `usesLessonFifteenSpacing` | `lib/translate.ts:3220` | `parsed.header.B === "第十五降E大调升c小调"` | Enables `lessonFifteenTransfers` on row 6 (already dead because file title is `"第十五课降E大调/c小调"`) | Remove dead title flag and transfer table. |

### 2. Hardcoded Transfer Tables, Row/Event Indexes, and Coordinate Arrays

| Construct | Location | Issue | Action |
|---|---|---|---|
| `sharedArticulationTransfers` | `lib/translate.ts:3434-3444` | Hardcoded `[rowIndex][eventIndex, delta]` for `土耳其进行曲*.jps` | Remove |
| `sharpContinuationTransfers` / `originalContinuationTransfers` | `lib/translate.ts:3446-3473` | Hardcoded per-row deltas switched by `usesSharpArticulationContinuation` (`event.code === "1#'+zy"`) | Remove |
| `lessonFifteenTransfers` | `lib/translate.ts:3475-3484` | Hardcoded row 6 deltas for Lesson 15 | Remove |
| `lessonSevenTransfers` | `lib/translate.ts:3486-3495` | Hardcoded rows 7, 9 deltas for Lesson 7 | Remove |
| `lessonNineTransfers` | `lib/translate.ts:3497-3511` | Hardcoded rows 7–13 deltas for Lesson 9 | Remove |
| `lessonFourteenTransfers` | `lib/translate.ts:3513-3525` | Hardcoded rows 4, 6, 7, 9 deltas for Lesson 14 | Remove |
| `lessonFourSecondRowCoordinates` | `lib/translate.ts:3533-3541`, `3709-3714` | 23 hardcoded pixel X coordinates for Lesson 4 row 1 | Remove |
| Bar X override `rowIndex === 4 && eventIndex === 22` | `lib/translate.ts:3744-3748` | Hardcoded `"771.70967741935"` | Remove |
| Bar X override `rowIndex === 7 && eventIndex === 13` | `lib/translate.ts:3749-3750` | Lesson 14 specific bar shift | Remove |
| Bar code mutation `rowIndex === 9 && eventIndex === 33` | `lib/translate.ts:3753-3755` | Appends `)` to a specific bar code | Remove |
| `naturalGeometryCorrection` | `lib/translate.ts:3846-3859` | Hardcoded `x.toFixed(11)` tweaks (`603.895...`, `701.840...`, `847.549...`, `501.425...`) | Remove |
| `duplicatesLegacySplitSlur` | `lib/translate.ts:4171-4181` | Hardcoded `rowIndex === 9 && eventIndex === 34` | Remove |
| `rowIndex === 4 && rowEvents[eventIndex - 1]?.articulations?.includes("bc")` | `lib/translate.ts:4200` | Row-index guard on tenuto (`bc`) slur clearance | Remove `rowIndex === 4 &&` so it applies generically whenever the preceding note has `bc` |

### 3. Single-Fixture `event.code` and Coordinate-String Checks

| Location | Current Check | Generic Replacement |
|---|---|---|
| `lib/translate.ts:256` | `startsAudibly && formattedX1 === "495.42570281125"` | Remove exact-coordinate string hack |
| `lib/translate.ts:3221` | `usesSharpArticulationContinuation = events.some(e => e.code === "1#'+zy")` | Remove (only toggled Turkish March transfer tables) |
| `lib/translate.ts:3527-3532` | `naturalTransitionCorrection` checking `event.code === "5,//)"` and `"1//)!"` | Remove exact-code micro-offsets |
| `lib/translate.ts:2048` | `measureSlashNotes[0]?.code === "6,//"` | Generalize to structural check (measure starts with a low sixteenth slash note in a 6-note slash measure) or test removal |
| `lib/translate.ts:2068-2075` | `event.code === "3/"`, `event.code === "1'/"`, `previousEvent?.code === "2'/)" && event.code === "3'/"` | Generalize to structural duration/pitch-neighbor/accidental/slur checks (or remove if unnecessary) |
| `lib/translate.ts:3621` | `rowEvents.some(e => e.code === "7,,//)")` | Generalize to `rowEvents.some(e => e.octave <= -2 && e.durationMark === "//" && Boolean(e.slurEndCount))` |
| `lib/translate.ts:4414-4423` | `event.code === "5//)"`, `["5,//)", "1///)"].includes(event.code)` | Generalize to duration + slur + grace-in-measure structural conditions |
| `lib/translate.ts:4467` | `measureFirstSlashCode !== "5,//)"` | Generalize to structural check (`measureFirstSlashDuration !== "//" || !measureFirstSlashSlurEnd`) |

### 4. Known Tradeoff: IEEE-754 Rounding Lookup Maps

`ORACLE_ULP_DRIFT` and the decimal lookup tables inside `formatSvgNumber` (`lib/translate.ts:4648-4779`) and `formatNaturalPrimaryCoordinate` (`lib/translate.ts:4781-4893`) are keyed on exact decimal values (not titles, filenames, or row/event indexes) to match the external Zhipu renderer's IEEE-754 rounding behavior on 1-ULP boundaries. Removing them is tracked as a separate follow-up because doing so requires switching coordinate arithmetic to exact rationals (`BigInt` numerator/denominator) or relaxing exact-byte oracle assertions in `scripts/verify-translate.mjs`.

## Implementation Steps

1. **Remove all `parsed.header.B` checks** and delete `usesAnnotatedLessonLayout`, `usesLegacyArticulationSpacing`, `usesSharpArticulationContinuation`, `usesLessonFourSpacing`, `usesLessonSevenSpacing`, `usesLessonNineSpacing`, `usesLessonFourteenSpacing`, and `usesLessonFifteenSpacing`.
2. **Delete all hardcoded transfer tables, coordinate arrays, and row/event index overrides** listed in Section 2.
3. **Replace/remove single-fixture `event.code` and coordinate-string hacks** listed in Section 3 with structural equivalents.
4. **Update `usesNaturalWidthLayout`** so `sustainedOrnament` (`cy`/`cy+`) uses natural widths generically, and keep mixed-group natural widths active for any row with grouped + plain notes when `useNaturalWidths` is enabled (preserving `BigInt` precision when `groupedXScaled` is active).
5. **Run all verification tests** (`verify:transpose`, `verify:accidental-rules`, `verify:save-script`, `verify:svg-pages`, `verify:musicxml`, `verify:jps-to-musicxml`, `verify:translate`, `verify:songs`, `tsc --noEmit`).
6. **Verify title-independence**: programmatically confirm that renaming `B:` titles on Lessons 4, 7, 9, 14, 15, and `土耳其进行曲` produces identical layout geometry (differing only in the rendered title text).
7. **Adjust tests if any hardcoded-coordinate oracle assertion only existed for deleted per-file hacks**, replacing it with structural/layout invariants (no overlap, valid glyph placement, exact note/bar counts, monotonic X ordering, closing bar alignment).
8. **Record results** in `bug-fixes/`.

## Acceptance Criteria

- Zero `parsed.header.B` branches controlling layout, spacing, or glyph generation in `lib/translate.ts`.
- Zero `rowIndex === <constant>` or `eventIndex === <constant>` layout overrides in `lib/translate.ts`.
- Zero hardcoded coordinate arrays or per-row transfer tables in `lib/translate.ts`.
- Zero title/filename-dependent SVG differences (changing `B:` only changes the rendered title text).
- All verification scripts in `package.json` pass with exit code `0`, and `tsc --noEmit` passes.
