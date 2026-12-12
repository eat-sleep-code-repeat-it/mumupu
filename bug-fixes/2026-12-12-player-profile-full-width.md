# Player profile full-width layout

- Symptoms: Player profile content appeared centered within a narrow column, leaving large empty margins in the Help popup's right pane.
- Root cause: The Markdown article was capped at `max-w-5xl` and centered.
- Fix: Removed the max-width constraint and reduced the responsive page padding while keeping a readable gutter.
- Verification: Confirmed the article spans the available iframe width in the browser; targeted ESLint, TypeScript, and `git diff --check` pass.
