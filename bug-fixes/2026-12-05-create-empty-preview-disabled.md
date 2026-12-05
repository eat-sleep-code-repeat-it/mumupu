# Create page empty preview disabled

- **Symptoms:** On `/create`, clicking Preview with an empty script attempted to render no content.
- **Root cause:** The Preview mode button only checked the current render cache and did not guard empty Create-page scripts.
- **Fix:** Disable Preview for Create-page scripts whose text is empty or whitespace-only, and add a handler guard so it cannot be triggered programmatically.
- **Update:** `/create` now opens with a standard JPS header and an empty `Q:` body line. Preview remains disabled until the body contains renderable text.
- **Verification:** Open `/create`, confirm Preview is disabled initially, enter text, and confirm Preview becomes enabled.
