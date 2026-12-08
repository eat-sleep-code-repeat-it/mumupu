# Zhipu semitone input width

- **Symptoms:** The `/zhipu` semitone input used the old width, and stepper controls were missing on a real Android phone.
- **Root cause:** The separate Zhipu input relied on viewport-width styling, which did not reliably identify touch devices; mobile browsers may also hide native steppers.
- **Fix:** Match the compact responsive width and show explicit up/down controls for coarse-pointer touch devices, independent of viewport width.
- **Verification:** Confirmed touch-pointer media styling, disabled states, and matching input widths; lint passes.
