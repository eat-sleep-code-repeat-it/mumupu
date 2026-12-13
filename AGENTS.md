<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

## Bug Fix Records

Whenever an issue is fixed, add a concise Markdown record describing the symptoms, root cause, fix, and verification steps to `bug-fixes/`.

## Score Rendering

The home viewer and Create page must use the local `/api/translate` renderer for previews and SVG downloads. Do not route either through `/api/jianpu`, which calls the external Zhipu renderer.

The `/zhipu` page is the only user-facing page that should call the external renderer. Parity checks may use it for validation, but must not make it part of runtime preview or export rendering.
<!-- END:nextjs-agent-rules -->
