# Cleanup & Hardening Progress (`dev-rename-file-2027-01-gravity`)

Date: 2026-12-24
Starting Commit: `b892b16`

## Checklist

- [ ] **#1** Remove `ORACLE_ULP_DRIFT` and decimal lookup tables in `lib/translate.ts`, and replace brittle exact-string coordinate checks in `scripts/verify-translate.mjs` with `1e-9` px float tolerance (keeping exact XML/tag/attribute/text equality).
- [ ] **#2** Check external oracle cache status (`example-001-paipaizuo.jps`, `memory-from-cats.jps`, and 6 uncached songs); record exact command needed outside the sandbox if network is unavailable.
- [ ] **#3** Add `N:` + `[fenye]` regression tests covering the new book index files (`public/Chromatic-Harmonica-Solos/index.jps`, `public/Chromatic-Harmonica-Songbook/index.jps`, `public/何家义-Virtuoso Harmonica Solos/index.jps`).
- [ ] **#4** Verify detailed layout diagnostics on the 4 generic-layout songs (`G弦上的咏叹调.jps`, `伦敦德里小调-Londonderry-寒山版.jps`, `土耳其进行曲.jps`, `土耳其进行曲-A.jps`).
- [ ] **#5** Verify `next build`, `tsc --noEmit`, and all verification scripts pass.
- [ ] **#6** Summarize final status and remaining user-action items (visual spot-check, cache refresh if desired, PR/merge).

## Log

- **2026-12-24:** Started cleanup sequence on `dev-rename-file-2027-01-gravity` at `b892b16`.
