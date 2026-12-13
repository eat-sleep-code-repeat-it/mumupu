# A-flat key signature letter

- **Symptom:** A script with `D: A$` showed the key-signature marker but omitted the letter A.
- **Root cause:** The local renderer referenced `diaohao_zimu_a`, but that glyph was missing from its available definitions.
- **Fix:** Add the A key-letter glyph and a focused regression assertion for A-flat keys.
- **Verification:** The A-flat regression assertion passes in `pnpm run verify:translate`. The full suite still reports cached-parity mismatches for `example-001-paipaizuo.jps` and `memory-from-cats.jps`.
