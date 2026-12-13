import type { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { extractVideoId } from "./utils.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const exportsDir = resolve(root, "exports");
export const markdownDir = resolve(root, "markdown");

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function writeCsv(filename: string, rows: Record<string, unknown>[], columns: string[]): void {
  const lines = [
    columns.join(","),
    ...rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(",")),
  ];
  writeFileSync(resolve(exportsDir, filename), lines.join("\n"), "utf8");
}

function shortDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "Unknown";
  try {
    return new Date(value).toISOString().slice(0, 10);
  } catch {
    return value;
  }
}

function videoMarkdown(row: Record<string, unknown>): string {
  const title = typeof row.title === "string" ? row.title : "Unavailable";
  const description = typeof row.description === "string" ? row.description : "Unavailable";
  return [
    `## ${title}`,
    "",
    "- **Artist:** Risa Minami (南里沙)",
    "- **Composer:** Unknown (unverified)",
    "- **Category:** See classification data",
    `- **Published:** ${shortDate(row.published_at)}`,
    `- **Duration:** ${typeof row.duration_formatted === "string" ? row.duration_formatted : "Unknown"}`,
    `- **Video ID:** \`${row.video_id}\``,
    `- **YouTube:** ${row.video_url}`,
    `- **Short URL:** ${row.short_url}`,
    `- **Metadata status:** ${row.metadata_status}`,
    `- **Description:** ${description.replace(/\r?\n/g, " ").slice(0, 500)}`,
    "",
    "---",
    "",
  ].join("\n");
}

export interface CompletenessReport {
  total: number;
  complete: number;
  regular: number;
  shorts: number;
  livestreams: number;
  classified: number;
  incomplete: number;
  failures: number;
  manualReview: number;
  relationships: number;
}

export function generateOutputs(db: DatabaseSync): CompletenessReport {
  mkdirSync(exportsDir, { recursive: true });
  mkdirSync(markdownDir, { recursive: true });

  const videos = db.prepare("SELECT * FROM videos ORDER BY COALESCE(published_at, collection_date) DESC").all() as Record<string, unknown>[];
  const songs = db.prepare("SELECT * FROM songs ORDER BY song_id").all() as Record<string, unknown>[];
  const musicians = db.prepare("SELECT * FROM musicians ORDER BY musician_id").all() as Record<string, unknown>[];
  const classifications = db.prepare("SELECT * FROM classifications ORDER BY video_id, category").all() as Record<string, unknown>[];

  let relationshipCount = 0;
  const linkPattern = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?[^\s]+|youtu\.be\/[A-Za-z0-9_-]+)/g;
  const insertRelationship = db.prepare(`
    INSERT OR IGNORE INTO video_relationships(
      short_video_id, full_video_id, relationship_type, evidence, confidence
    ) VALUES (?, ?, 'full_version_of', ?, 'medium')
  `);
  for (const row of videos) {
    if (row.video_type !== "Short") continue;
    const text = `${String(row.title ?? "")}\n${String(row.description ?? "")}`;
    for (const urlMatch of text.match(linkPattern) ?? []) {
      const fullId = extractVideoId(urlMatch);
      if (!fullId || fullId === String(row.video_id)) continue;
      const result = insertRelationship.run(
        String(row.video_id),
        fullId,
        `Direct URL found in title or description: ${urlMatch}`,
      );
      relationshipCount += Number(result.changes);
    }
  }
  const relationships = db.prepare("SELECT * FROM video_relationships ORDER BY short_video_id").all() as Record<string, unknown>[];

  writeCsv("all_videos.csv", videos, [
    "video_id", "title", "video_url", "short_url", "published_at", "broadcast_at",
    "duration_seconds", "duration_formatted", "description", "thumbnail_url",
    "view_count", "like_count", "channel_name", "video_type", "is_live",
    "collection_date", "metadata_status", "source_sections", "unavailable",
  ]);
  const jsonVideos = videos.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([key]) => key !== "raw_metadata")),
  );
  writeFileSync(resolve(exportsDir, "all_videos.json"), JSON.stringify(jsonVideos, null, 2), "utf8");
  writeCsv("songs.csv", songs, [
    "song_id", "title_japanese", "composer",
    "original_artist", "attribution_status", "source_url",
  ]);
  writeCsv("musicians.csv", musicians, ["musician_id", "name"]);
  writeCsv("relationships.csv", relationships, [
    "short_video_id", "full_video_id", "relationship_type", "evidence", "confidence",
  ]);
  writeFileSync(resolve(exportsDir, "classifications.json"), JSON.stringify(classifications, null, 2), "utf8");

  const categoryFiles: Record<string, string> = {
    chromatic_solo: "01_chromatic_harmonica_solo.md",
    harmonica_ewi: "02_harmonica_ewi.md",
    live_concert: "03_live_concerts.md",
    livestream: "04_livestreams.md",
    shorts: "05_shorts.md",
    other: "06_other_videos.md",
  };
  for (const [category, filename] of Object.entries(categoryFiles)) {
    const rows = db.prepare(`
      SELECT v.* FROM videos v
      JOIN classifications c ON c.video_id = v.video_id
      WHERE c.category = ?
      ORDER BY COALESCE(v.published_at, v.collection_date) DESC
    `).all(category) as Record<string, unknown>[];
    const content = `# ${category.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}\n\n`
      + rows.map((row) => videoMarkdown(row)).join("\n");
    writeFileSync(resolve(markdownDir, filename), content, "utf8");
  }

  const complete = videos.filter((row) => row.metadata_status === "Complete").length;
  const report: CompletenessReport = {
    total: videos.length,
    complete,
    regular: videos.filter((row) => row.video_type === "Regular").length,
    shorts: videos.filter((row) => row.video_type === "Short").length,
    livestreams: videos.filter((row) => row.video_type === "Livestream" || row.video_type === "Archived livestream").length,
    classified: new Set(classifications.map((row) => row.video_id)).size,
    incomplete: videos.filter((row) => row.metadata_status !== "Complete").length,
    failures: videos.filter((row) => typeof row.last_error === "string" && row.last_error.length > 0).length,
    manualReview: classifications.filter((row) => row.manual_review === 1).length,
    relationships: relationships.length,
  };

  const overview = [
    "# Risa Minami YouTube Database Overview",
    "",
    `- Collection updated: ${new Date().toISOString()}`,
    "- Collection channel: Risa Minami (南里沙)",
    "- Channel ID: `UCRRYibxa_JZC60aGOMj_JNw`",
    "- Channel URL: https://www.youtube.com/@minamirisa",
    "- Database: `database/risa_minami.db`",
    "",
    "## Completeness report",
    "",
    `- Total videos discovered: ${report.total}`,
    `- Total metadata records successfully extracted: ${report.complete}`,
    `- Regular videos: ${report.regular}`,
    `- Shorts: ${report.shorts}`,
    `- Livestreams: ${report.livestreams}`,
    `- Classified performances: ${report.classified}`,
    `- Incomplete records: ${report.incomplete}`,
    `- Extraction failures: ${report.failures}`,
    `- Videos requiring manual review: ${report.manualReview}`,
    `- Detected full-version relationships: ${report.relationships}`,
  ].join("\n");
  writeFileSync(resolve(markdownDir, "00_overview.md"), overview, "utf8");

  const songIndex = [
    "# Song Index",
    "",
    ...songs.map((song) =>
      `- ${String(song.title_japanese ?? "Unknown")} (composer: ${String(song.composer ?? "Unknown")}, status: ${String(song.attribution_status ?? "unverified")})`,
    ),
  ].join("\n");
  writeFileSync(resolve(markdownDir, "07_song_index.md"), songIndex, "utf8");

  return report;
}
