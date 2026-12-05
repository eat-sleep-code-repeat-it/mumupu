# Mobile semitone controls

- **Symptoms:** On mobile, the semitone number input did not show native up/down spinner arrows.
- **Root cause:** Mobile browsers commonly hide number-input spinners and provide no consistent touch affordance.
- **Fix:** Add explicit minus and plus buttons next to the semitone input on mobile, while retaining the numeric input and desktop behavior.
- **Verification:** Open Script view at a mobile viewport, confirm the minus and plus controls are visible, and verify they increment or decrement the entered semitone shift.
