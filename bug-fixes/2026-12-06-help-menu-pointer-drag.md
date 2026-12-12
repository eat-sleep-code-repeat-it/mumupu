# Help menu pointer resizing

- Symptoms: Dragging the Help popup divider did not resize the menu when the pointer moved into the content pane.
- Root cause: The content pane is an iframe, so it stopped delivering pointer movement to the parent window's resize listener.
- Fix: Capture the pointer on the divider at drag start so movement continues to reach the parent while crossing the iframe.
- Verification: Confirmed dragging updates the divider width in the browser; targeted ESLint, TypeScript, and `git diff --check` pass.
