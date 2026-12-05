# Home page mobile layout

- **Symptoms:** The home page could feel cramped on small screens: the toolbar consumed extra space, preview padding reduced the score area, and the help dialog did not use enough of a phone-sized viewport.
- **Root cause:** The layout relied on desktop-oriented spacing and had no explicit mobile viewport configuration.
- **Fix:** Added an explicit device-width viewport, safe viewport sizing, and mobile-safe spacing for the home layout and help dialog; kept touch-friendly controls and compact preview padding on small screens. The help dialog is edge-to-edge and fullscreen on mobile and desktop.
- **Fix update:** Removed the redundant Home link from the Help page; the fullscreen dialog provides a Close button instead.
- **Verification:** `npm run lint` completed with no errors (2 existing unused-variable warnings), `npm run build` completed successfully, and browser inspection confirmed no horizontal overflow at 320px and 390px. At mobile widths, the help dialog is set to `m-0 h-screen w-screen`, with a measured 390×844px viewport fill at 390px width.
