# Script view hides navigation link

- **Symptoms:** Script view showed the Create/Home navigation button, which is only useful when previewing.
- **Root cause:** The navigation link was rendered regardless of workspace mode.
- **Fix:** Render the Create or Home link only when preview mode is active.
- **Verification:** Open the home or Create page in preview, confirm the navigation link is visible, switch to Script, and confirm the link is hidden.
