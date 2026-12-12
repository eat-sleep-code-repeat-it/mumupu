# Project: Build a Complete YouTube Video Database for Chromatic Harmonica Artist Risa Minami (南里沙)

## 1. Objective

Build a reliable, repeatable data-extraction application that collects and maintains a comprehensive database of videos published on the official YouTube channel of Japanese chromatic harmonica performer **Risa Minami (南里沙)**.

The goal is to identify and catalog every publicly accessible video on the channel, including regular videos, YouTube Shorts, livestreams, and archived livestreams.

This is intended to become a long-term research database, not a one-time list.

## 2. Target Channel

- Artist: 南里沙 (Risa Minami)
- Official YouTube channel: https://www.youtube.com/@minamirisa
- Channel ID: `UCRRYibxa_JZC60aGOMj_JNw`
- Videos: https://www.youtube.com/@minamirisa/videos
- Shorts: https://www.youtube.com/@minamirisa/shorts
- Live streams: https://www.youtube.com/@minamirisa/streams
- Official website: https://minamirisa.com/
- Yutura channel index: https://yutura.net/channel/6018/

The channel has approximately 900+ videos. Do not assume that the current video count is fixed.

## 3. Technical Requirements

### Technology preference: TypeScript implementation

Implement this project entirely in TypeScript/Node.js rather than Python.

Use:
- Node.js
- TypeScript
- `youtube-dl-exec` as the primary yt-dlp wrapper
- SQLite (`better-sqlite3` or another suitable TypeScript-compatible library)
- Zod for metadata validation
- A suitable CSV and Markdown generation library

Requirements:
1. Use yt-dlp through the TypeScript wrapper to enumerate and extract YouTube video metadata.
2. Use structured TypeScript interfaces for all video records.
3. Preserve raw extraction results in addition to normalized database records.
4. Implement retry, incremental updates, duplicate detection, and resumable extraction.
5. Use asynchronous processing with controlled concurrency.
6. Never download video or audio unless explicitly requested.
7. Make sure all dependencies and the yt-dlp executable can be installed and maintained on Windows.
8. Include automated tests using Vitest.
9. Do not introduce Python as an application runtime dependency.
10. Document that yt-dlp itself remains an external executable, even though the application is implemented in TypeScript.

Before choosing the package, check its current maintenance status, compatibility, and TypeScript declarations.

Avoid downloading video or audio content by default. Extract metadata and public descriptions only. Respect YouTube terms, rate limits, and access restrictions. Do not bypass authentication, CAPTCHAs, or anti-bot protections.

The solution should support incremental updates and resume after interruption.

## 4. Data Collection: Capture Every Video

Extract all available public videos from the specified channel.

For every video, collect these fields:

| Field | Description |
|---|---|
| video_id | YouTube video ID; unique primary key |
| title | Original Japanese video title |
| video_url | Canonical URL: https://www.youtube.com/watch?v=VIDEO_ID |
| short_url | https://youtu.be/VIDEO_ID |
| published_at | Original publication date and time, if available |
| duration_seconds | Duration in seconds |
| duration_formatted | HH:MM:SS or MM:SS |
| description | Full public video description |
| thumbnail_url | Video thumbnail URL |
| view_count | View count, if available |
| like_count | Like count, if available |
| channel_name | Channel name |
| video_type | Regular / Short / Livestream / Archived livestream |
| is_live | Whether the video is a livestream or livestream archive |
| collection_date | Date this metadata was collected |
| metadata_status | Complete / Partial / Unavailable |

Important:
- Preserve original Japanese titles.
- Do not fabricate missing information.
- Use NULL or an explicit `Unknown` value for unavailable fields.
- Keep the video ID as the unique key to prevent duplicate records.
- Distinguish the publication date from the livestream broadcast date when both are available.
- Record metadata collection errors for later retry.

## 5. Classification: Music and Performance Categories

Create a classification system that assigns each video to one or more categories.

### Primary categories

1. `chromatic_solo`
   - 南里沙 playing chromatic harmonica alone.
   - Includes solo performances and covers.

2. `harmonica_ewi`
   - Chromatic harmonica combined with EWI.
   - Includes performances where Risa Minami plays both instruments.

3. `live_concert`
   - Concerts, stage performances, festivals, and public events.
   - Include performances with other musicians.

4. `livestream`
   - 「南里沙のココだけの話」 and other live broadcasts.
   - Include archived broadcasts.

5. `shorts`
   - YouTube Shorts.
   - Add a secondary performance category when the actual content can be identified.

6. `other`
   - Interviews, announcements, travel, teaching, behind-the-scenes, promotional material, etc.

### Additional metadata

Where possible, identify:

- Instrument(s): Chromatic Harmonica / EWI / Piano / Guitar / Other
- Performance format: Solo / Duo / Ensemble / Concert / Livestream / Short
- Song title
- Composer
- Original artist
- Collaborating musicians
- Venue or event
- Language
- Whether the video contains a complete performance or only an excerpt

Classification should use the title, description, and other available metadata. Use automated rules as a first pass, but mark uncertain classifications for manual review.

Do not classify a video as a chromatic harmonica solo merely because the channel belongs to a chromatic harmonica performer.

## 6. Song and Composer Identification

For performance videos, attempt to extract:

- Japanese song title
- English title, if known
- Chinese title, if known
- Composer
- Original singer or artist
- Arrangement information
- Collaborating musicians

Examples of title patterns:

- `曲名 / 作曲者`
- `曲名 / 原唱者`
- `曲名（Chromatic Harmonica Cover）`
- `曲名 / クロマチックハーモニカ・EWI`

Use the original video description as the primary source.

If composer information is inferred from an external reference, record the source URL and mark the attribution as inferred or externally verified.

Never invent a composer or collaborator.

## 7. Full Version and Short Relationships

Many Shorts may be excerpts of longer performances.

Inspect descriptions for links to full versions.

Create a relationship table:

- short_video_id
- full_video_id
- relationship_type
- evidence
- confidence

Relationship types:
- `full_version_of`
- `excerpt_from`
- `related_performance`

Do not assume two videos are related solely because their titles are similar.

## 8. Database Design

Use SQLite.

Suggested tables:

### videos
Stores all YouTube video metadata.

### classifications
Stores primary and secondary classifications.

### songs
Stores normalized song titles and composer information.

### video_songs
Links videos to songs.

### musicians
Stores performer and collaborator information.

### video_musicians
Links videos to musicians and their roles.

### video_relationships
Stores Shorts-to-full-version and other video relationships.

### collection_logs
Stores extraction timestamps, errors, retries, and processing status.

Design the schema so new artists and channels can be added in the future.

## 9. Markdown Output

Generate a Markdown database with a clear directory structure.

Suggested output:

```text
risa_minami_database/
├── README.md
├── database/
│   └── risa_minami.db
├── exports/
│   ├── all_videos.csv
│   ├── all_videos.json
│   ├── songs.csv
│   └── musicians.csv
├── markdown/
│   ├── 00_overview.md
│   ├── 01_chromatic_harmonica_solo.md
│   ├── 02_harmonica_ewi.md
│   ├── 03_live_concerts.md
│   ├── 04_livestreams.md
│   ├── 05_shorts.md
│   ├── 06_other_videos.md
│   └── 07_song_index.md
└── scripts/
    ├── collect_videos.py
    ├── extract_metadata.py
    ├── classify_videos.py
    ├── enrich_songs.py
    ├── generate_markdown.py
    └── update_database.py
```

### Markdown entry format

Each video must have its own entry, with a working direct link.

Example:

```markdown
## 001. Wellerman（ウェラーマン）

- **Artist:** Risa Minami (南里沙)
- **Composer:** Traditional sea shanty
- **Category:** Harmonica + EWI
- **Instruments:** Chromatic Harmonica × 2, EWI × 2
- **Collaborators:** Risa Minami (self-performed ensemble)
- **Published:** 2026-10-31
- **Duration:** 02:28
- **Video ID:** `Ogwo62T87ow`
- **YouTube:** https://www.youtube.com/watch?v=Ogwo62T87ow
- **Short URL:** https://youtu.be/Ogwo62T87ow
- **Description:** Performance by Risa Minami.

---
```

The example is illustrative. Validate all data against the actual video before importing it.

Requirements:
- Every entry must have a direct YouTube URL.
- Use stable video IDs.
- Sort entries by publication date, newest first.
- Keep original Japanese titles.
- Add English and Chinese translations only when reasonably verified.
- Clearly distinguish verified information from inferred information.
- Include source links for external song and composer research.

## 10. Completeness and Quality Control

Completeness is a critical requirement.

Implement the following checks:

1. Compare the number of extracted video IDs against the channel's accessible video listing.
2. Check all three channel sections: videos, shorts, and streams.
3. Detect duplicate video IDs.
4. Identify videos with missing titles, dates, or durations.
5. Retry failed metadata extraction.
6. Identify videos that have been removed, made private, or become unavailable.
7. Keep a collection timestamp for every record.
8. Generate a report showing:
   - Total videos discovered
   - Total metadata records successfully extracted
   - Number of regular videos
   - Number of Shorts
   - Number of livestreams
   - Number of classified performances
   - Number of incomplete records
   - Number of extraction failures
   - Number of videos requiring manual review

Do not claim that the database is complete merely because the extraction command finished.

The README must explicitly state the collection date, collection method, accessible video count, and known limitations.

## 11. Incremental Update

Provide a command such as:

```bash
python scripts/update_database.py
```

It should:

1. Retrieve the channel's latest video listings.
2. Discover newly published videos.
3. Identify previously collected videos.
4. Extract metadata only for new or changed records.
5. Retry records with incomplete metadata.
6. Update classifications where necessary.
7. Regenerate CSV, JSON, and Markdown outputs.
8. Produce a summary of changes.

Never delete historical records automatically just because a video is no longer publicly accessible.

## 12. Testing

Create tests for:

- Video ID extraction
- Canonical URL generation
- Duplicate detection
- Duration formatting
- Publication date parsing
- Video type classification
- Song title extraction
- Full-version link detection
- Markdown generation
- Incremental update behavior

Use a small initial sample before attempting the full channel.

## 13. Implementation Workflow

Work in these phases:

**Phase 1 — Inspect and design**
- Inspect the existing workspace.
- Check Python and dependency availability.
- Propose architecture and database schema.
- Explain the data collection method and limitations.

**Phase 2 — Build extraction**
- Implement channel enumeration.
- Extract metadata.
- Store results in SQLite.
- Add retry and resume capabilities.

**Phase 3 — Classification**
- Implement video type and performance classification.
- Extract song titles and composer information.
- Identify Shorts and full-version relationships.

**Phase 4 — Generate database outputs**
- Generate Markdown, CSV, and JSON.
- Generate summary and quality-control reports.

**Phase 5 — Validate**
- Test against a sample of videos.
- Run the full extraction.
- Report exact counts and unresolved issues.

**Phase 6 — Maintain**
- Implement incremental updates.
- Document how to update the database in the future.

## 14. Important Instructions to Copilot

- Do not stop after collecting the latest 20 or 50 videos.
- Do not use search-engine results as the sole source of the video inventory.
- Do not generate fake video IDs or guessed YouTube URLs.
- Do not silently skip inaccessible videos.
- Do not fabricate durations, composers, publication dates, or collaborators.
- Do not claim all 900+ videos have been collected until the completeness checks support that claim.
- Preserve all raw metadata so classification and translation can be improved later.
- Make the extraction process reproducible.
- Prefer a robust automated solution over manually maintained lists.

**First, inspect my current VS Code workspace and give me a concrete implementation plan. Then implement the project step by step, testing each phase before moving to the next.**