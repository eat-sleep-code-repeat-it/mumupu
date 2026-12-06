# Hide MusicXML export button

- **Symptoms:** The MusicXML export control was visible despite export not being fully reliable.
- **Root cause:** The home Script toolbar rendered the export control unconditionally in script mode.
- **Fix:** Hide the control while preserving the existing export implementation for later restoration.
- **Verification:** Confirm the home Script toolbar no longer displays Export MusicXML.
