# Risa Minami YouTube Video Database

## Status

- **Collection date:** 2026-12-12T22:57:01.429Z
- **Collection method:** TypeScript + youtube-dl-exec/yt-dlp enumeration across `/videos`, `/shorts`, and `/streams`
- **Accessible video count:** 911 unique IDs discovered by enumeration; 911 IDs found in this run
- **State:** Metadata pending attempts: 25; complete metadata: 737 of 911
- **Application runtime:** Node.js / TypeScript only
- **External executable:** yt-dlp remains external; `youtube-dl-exec` manages the local wrapper and executable installation

## Implementation plan

1. Enumerate the channel's Videos, Shorts, and Streams sections into SQLite.
2. Extract public metadata with Zod validation, retries, controlled concurrency, and resumable pending-record queues.
3. Apply rule-based classifications and mark uncertain results for manual review.
4. Extract only verifiable song and Shorts relationship evidence.
5. Export the site JSON and category Markdown files.
6. Test with a small sample before full-channel collection.
7. Generate exact completeness and limitation reports for the README.

## Project layout

- `database/risa_minami.db` - persistent SQLite database
- `exports/` - JSON data used by the site
- `markdown/` - generated Markdown database
- `src/` - TypeScript implementation
- `tests/` - Vitest tests

## Usage

```powershell
npm install
npm run build
npm test
npm run sample
npm run update
npm run update -- --batch 25
```

Video and audio downloads are not enabled. Only public metadata and descriptions are collected.
Updates are resumable and bounded to 25 pending metadata records per run by default. Completed records are not re-extracted, and rerunning the command continues with the next incomplete or retryable records.
The `/risa-minami` page displays the original Japanese metadata only.

## Known limitations

- YouTube may restrict metadata or return temporary failures; those records remain in the database for retries.
- Completeness is only reportable after all channel sections are reconciled.
- Rule-based classifications are proposals, not verified scholarly classifications.
- Composer and collaborator fields will remain Unknown unless supported by title, description, or an explicit source.
