# Zhipu semitone input width

- **Symptoms:** The `/zhipu` semitone input used the old width, and its native stepper controls were not visible on mobile.
- **Root cause:** The Zhipu page has a separate input, and mobile browsers may hide native number steppers.
- **Fix:** Match the compact responsive width and add a mobile up/down stepper beside the input.
- **Verification:** Confirmed mobile-only stepper controls, disabled states, and matching input widths; lint passes.
