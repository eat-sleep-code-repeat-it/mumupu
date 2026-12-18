# N text-only body lines

- Symptom: Body lines beginning with `N:` were treated as headers or omitted instead of appearing as text in the score.
- Root cause: The JPS parser and SVG body renderers only recognized `Q:` melody and `C:` lyric lines.
- Fix: Parse `N:` as a separate body-line type, render its escaped content left-aligned, and exclude it from note and lyric parsing.
- Verification: `npm run verify:translate` checks the `N:` example in `public/abc-spec/abc-examples.jps`, escaped text, unchanged notation events, and a text-only input without a melody line.
