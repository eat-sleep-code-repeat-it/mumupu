# Local `[fenye]` Page Breaks

## Symptoms

- The local viewer rendered only the score before the first `[fenye]` marker.
- Later marked sections were missing from preview and SVG downloads.

## Root Cause

- The local renderer limited output to the first marked section, and the translate API returned only one SVG.

## Fix

- Render each marked section as its own SVG page, repeating the document header on subsequent pages.
- Return all local pages and a vertically stacked SVG export; the viewer now displays and exports that full result.
- Preserve the existing single-page response content when no marker is present.

## Verification

- `pnpm run verify:svg-pages` renders `public/fanqie/003-沉思.jps` as three distinct pages and confirms `public/何家义改编版/良宵-D.jps` remains two pages; both retain notation and title metadata.
- ESLint reports zero errors; `lib/translate.ts` still has two unused-variable warnings outside this change.
