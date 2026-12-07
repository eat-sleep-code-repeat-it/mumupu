# Workspace mobile semitone controls

- **Symptoms:** The semitone field appeared without its decrement/increment buttons on Android; the Create page also hid its adjustment group in mobile preview.
- **Root cause:** Button visibility depended only on viewport width, and the Create preview explicitly hid the group below the desktop breakpoint.
- **Fix:** Keep controls visible at narrow widths or on coarse-pointer devices, show the Create adjustment group in mobile preview, and match the stepper button height to the toolbar at desktop breakpoints.
- **Verification:** Lint and production build pass; confirmed the viewport metadata uses device width, touch styling is independent of it, and stepper buttons match toolbar heights.
