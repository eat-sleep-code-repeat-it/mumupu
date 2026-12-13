# Project: Build a Complete YouTube Video Database for Chromatic Harmonica Artist Risa Minami (南里沙)

## 1. Project Objective

Build a reliable, repeatable, and maintainable data-extraction application that collects and maintains a comprehensive database of videos published on the official YouTube channel of Japanese chromatic harmonica performer **Risa Minami (南里沙)**.

The goal is to identify and catalog every publicly accessible video on the channel, including:

- Regular YouTube videos
- YouTube Shorts
- Livestreams
- Archived livestreams
- Concert performances
- Chromatic harmonica solo performances
- Chromatic harmonica + EWI performances
- Collaborations with other musicians

This is intended to become a long-term research database, not a one-time list.

The application must support incremental updates so that newly published videos can be added without collecting everything again.

## 2. Target YouTube Channel

- Artist: 南里沙 (Risa Minami)
- Official YouTube channel: https://www.youtube.com/@minamirisa
- Channel ID: `UCRRYibxa_JZC60aGOMj_JNw`
- Videos: https://www.youtube.com/@minamirisa/videos
- Shorts: https://www.youtube.com/@minamirisa/shorts
- Live streams: https://www.youtube.com/@minamirisa/streams
- Official website: https://minamirisa.com/
- Yutura channel index: https://yutura.net/channel/6018/
- Yutura latest videos: https://yutura.net/channel/6018/latest/

The channel has approximately 900+ videos. Do not assume that the current video count is fixed.

Always verify the channel identity using its channel ID rather than relying exclusively on its display name.

## 3. Technology Stack: TypeScript Only

Implement the application using TypeScript and Node.js.

Do not use Python as an application runtime dependency.

### Preferred technologies

| Purpose | Technology |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| Package manager | npm |
| YouTube metadata extraction | yt-dlp |
| Node.js wrapper | youtube-dl-exec |
| Database | SQLite |
| SQLite library | better-sqlite3 |
| Data validation | Zod |
| Testing | Vitest |
| Logging | Pino |
| Command-line interface | Commander |
| CSV export | csv-stringify or equivalent |
| Markdown generation | Native TypeScript templates |
| Configuration | dotenv |
| Date handling | date-fns |

Before implementation, check current package maintenance, compatibility, security, and TypeScript declarations.

### Important yt-dlp architecture decision

`youtube-dl-exec` is a Node.js/TypeScript wrapper around the external yt-dlp executable. It is not a TypeScript rewrite of yt-dlp.

The application should:

1. Invoke yt-dlp through the TypeScript wrapper.
2. Use yt-dlp's JSON output for structured metadata.
3. Avoid downloading video or audio files by default.
4. Manage the yt-dlp executable version and updates.
5. Capture errors