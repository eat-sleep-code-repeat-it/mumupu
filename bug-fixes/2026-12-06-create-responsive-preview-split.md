# Create page responsive preview split

- **Symptoms:** Narrow create-page view showed only the script panel.
- **Root cause:** Preview visibility followed the mobile single-panel mode, while split layout and controls were limited to desktop widths.
- **Fix:** Keep both panes available at every viewport size; auto-select side-by-side when the viewport is wider than tall and stacked otherwise. Resize events override the manual split toggle.
- **Verification:** Browser-checked both panes and orientations at 1280x900, 700x900, and 900x700; confirmed manual orientation resets on resize and preview hide/show still works. ESLint and TypeScript checks passed.
