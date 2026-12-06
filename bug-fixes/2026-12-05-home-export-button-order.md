# Home export button order

- **Symptoms:** In home Script view, Export MusicXML appeared after the transpose and save controls instead of beside Preview.
- **Root cause:** The export button was grouped with the rest of the script-editing actions.
- **Fix:** Place Export MusicXML directly after the Preview toggle in home Script view, preserving its existing disabled and exporting states. The button was subsequently hidden because export is not yet fully supported; its implementation and placement remain for future restoration.
- **Verification:** Confirm the home Script toolbar does not display Export MusicXML while the mode toggle remains visible.
