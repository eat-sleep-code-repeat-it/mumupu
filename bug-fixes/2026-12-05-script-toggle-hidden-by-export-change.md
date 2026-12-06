# Script toggle hidden by export change

- **Symptoms:** The Script/Preview toggle disappeared from the home toolbar.
- **Root cause:** The `hidden` utility intended for Export MusicXML was applied to the adjacent mode-toggle button instead.
- **Fix:** Restore the mode-toggle visibility and apply `hidden` specifically to Export MusicXML.
- **Verification:** Confirm the home toolbar shows Script in Preview mode, Preview in Script mode, and never shows Export MusicXML.
