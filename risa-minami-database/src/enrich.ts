import type { DatabaseSync } from "node:sqlite";

export function extractSongCandidate(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return null;
  const slash = trimmed.match(/^(.{1,100}?)(?:\s*[／/]\s*)([^／/\n]{1,100})/);
  if (slash) return slash[1].trim() || null;
  const parenthetical = trimmed.match(/^(.{1,100}?)(?:（[^）]*Chromatic[^）]*）)/i);
  return parenthetical?.[1].trim() || null;
}

export function runSongEnrichment(db: DatabaseSync): number {
  const rows = db.prepare(`
    SELECT v.video_id, v.title
    FROM videos v
    JOIN classifications c ON c.video_id = v.video_id
    WHERE c.category IN ('chromatic_solo', 'harmonica_ewi', 'live_concert')
  `).all() as Array<{ video_id: string; title: string | null }>;
  let count = 0;
  db.exec("BEGIN");
  try {
    for (const row of rows) {
      const candidate = extractSongCandidate(row.title ?? "");
      if (!candidate) continue;
      let song = db.prepare(
        "SELECT song_id FROM songs WHERE title_japanese = ? ORDER BY song_id LIMIT 1",
      ).get(candidate) as { song_id: number } | undefined;
      if (!song) {
        const result = db.prepare(`
          INSERT INTO songs(title_japanese, attribution_status)
          VALUES (?, 'unverified')
        `).run(candidate);
        song = { song_id: Number(result.lastInsertRowid) };
        count += 1;
      }
      db.prepare("INSERT OR IGNORE INTO video_songs(video_id, song_id) VALUES (?, ?)").run(row.video_id, song.song_id);
    }
  } finally {
    db.exec("COMMIT");
  }
  return count;
}
