# Lesson four mixed-triplet row layout

- **Symptoms:** The first two body rows of the selected lesson rendered with different note spacing than the Zhipu reference.
- **Root cause:** The local natural-width layout did not reproduce the reference's mixed-note and triplet positions on the second row.
- **Fix:** Align that row's local render coordinates with the reference and add regression checks for both rows.
- **Verification:** Targeted coordinate assertions and `npx tsc --noEmit` pass. `npx eslint lib/translate.ts scripts/verify-translate.mjs` reports no errors. `npm run verify:translate` still reports cached parity mismatches in four unrelated fixtures.
