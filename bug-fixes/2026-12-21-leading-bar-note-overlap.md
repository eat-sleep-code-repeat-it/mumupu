# Leading bar overlaps first note

- Symptom: On the selected lesson line, the first note rendered on top of its leading bar; adding `:` happened to avoid the overlap.
- Root cause: Ordinary leading bars were drawn at the left margin but did not advance the note cursor in non-natural layouts.
- Fix: Advance the cursor after an ordinary leading bar, without changing natural, grouped, or compact-dense layout behavior.
- Verification: `npm run verify:translate` checks that the first note on the selected line is separated from its leading bar.
