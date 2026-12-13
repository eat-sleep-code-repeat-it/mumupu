import { youtubeDl } from "youtube-dl-exec";
import type { DatabaseSync } from "node:sqlite";
import type { DiscoveredVideo } from "./types.js";
import { extractVideoId, canonicalUrl, formatDuration, nowIso, parsePublishedAt } from "./utils.js";

const CHANNEL = "https://www.youtube.com/@minamirisa";
const SECTION_URLS = {
  videos: `${CHANNEL}/videos`,
  shorts: `${CHANNEL}/shorts`,
  streams: `${CHANNEL}/streams`,
} as const;

function parsePlaylistOutput(output: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(output)) return output as Array<Record<string, unknown>>;
  if (typeof output === "object" && output !== null) {
    const result = output as Record<string, unknown>;
    if (Array.isArray(result.entries)) return result.entries as Array<Record<string, unknown>>;
  }
  if (typeof output === "string") {
    return output
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .filter((item) => item !== null)
      .map((item) => item as Record<string, unknown>);
  }
  return [];
}

export async function enumerateSection(
  section: keyof typeof SECTION_URLS,
  sample?: number,
): Promise<Array<Record<string, unknown>>> {
  const output = await youtubeDl(SECTION_URLS[section], {
    dumpSingleJson: true,
    flatPlaylist: true,
    skipDownload: true,
    playlistEnd: sample,
  });
  return parsePlaylistOutput(output);
}

export async function discoverVideos(sample?: number): Promise<DiscoveredVideo[]> {
  const map = new Map<string, DiscoveredVideo>();
  for (const section of Object.keys(SECTION_URLS) as Array<keyof typeof SECTION_URLS>) {
    const entries = await enumerateSection(section, sample);
    for (const entry of entries) {
      const candidate = typeof entry.id === "string"
        ? entry.id
        : typeof entry.url === "string"
          ? entry.url
          : null;
      if (!candidate) continue;
      const videoId = extractVideoId(candidate);
      if (!videoId) continue;
      const existing = map.get(videoId) ?? {
        videoId,
        title: typeof entry.title === "string" ? entry.title : null,
        sections: [] as DiscoveredVideo["sections"],
      };
      if (!existing.sections.includes(section)) existing.sections.push(section);
      existing.title = existing.title ?? (typeof entry.title === "string" ? entry.title : null);
      map.set(videoId, existing);
    }
  }
  return [...map.values()];
}

export async function extractMetadata(videoId: string, retries = 2): Promise<{ info: Record<string, unknown> | null; error: string | null }> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const result = await youtubeDl(canonicalUrl(videoId), {
        dumpSingleJson: true,
        skipDownload: true,
        noPlaylist: true,
        socketTimeout: 30,
      });
      if (typeof result === "string") {
        return { info: JSON.parse(result) as Record<string, unknown>, error: null };
      }
      return { info: result as unknown as Record<string, unknown>, error: null };
    } catch (error) {
      if (attempt === retries) {
        return { info: null, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
  return { info: null, error: "Unknown extraction failure" };
}

async function metadataWorker(db: DatabaseSync, videoIds: string[], concurrency = 3): Promise<number> {
  let cursor = 0;
  let attempted = 0;
  const workers = Array.from({ length: Math.min(concurrency, videoIds.length) }, async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= videoIds.length) return;
      const videoId = videoIds[index];
      const { info, error } = await extractMetadata(videoId);
      storeMetadata(db, videoId, info, error);
      attempted += 1;
    }
  });
  await Promise.all(workers);
  return attempted;
}

export function storeMetadata(
  db: DatabaseSync,
  videoId: string,
  info: Record<string, unknown> | null,
  error: string | null,
): void {
  const runAt = nowIso();
  if (!info) {
    db.prepare(`
      UPDATE videos
      SET collection_date = ?, metadata_status = 'Unavailable', last_error = ?
      WHERE video_id = ?
    `).run(runAt, error, videoId);
    db.prepare(`
      INSERT INTO collection_logs(run_at, stage, video_id, status, message)
      VALUES (?, 'metadata', ?, 'failed', ?)
    `).run(runAt, videoId, error);
    return;
  }

  const title = typeof info.title === "string" ? info.title : null;
  const description = typeof info.description === "string" ? info.description : null;
  const duration = typeof info.duration === "number" ? Math.floor(info.duration) : null;
  const publishedAt = parsePublishedAt(info);
  const liveStatus = typeof info.live_status === "string" ? info.live_status : null;
  const availability = typeof info.availability === "string" ? info.availability : null;
  const unavailable = availability !== null && !["public", "unlisted", "needs_auth"].includes(availability);
  const sectionRow = db.prepare("SELECT source_sections FROM videos WHERE video_id = ?").get(videoId) as { source_sections: string } | undefined;
  const sections = JSON.parse(sectionRow?.source_sections ?? "[]") as string[];
  let videoType: "Regular" | "Short" | "Livestream" | "Archived livestream" = "Regular";
  if (sections.includes("shorts")) videoType = "Short";
  else if (liveStatus === "is_live" || liveStatus === "is_upcoming") videoType = "Livestream";
  else if (liveStatus === "was_live" || liveStatus === "post_live") videoType = "Archived livestream";

  const missing = !title || duration === null || !publishedAt;
  const metadataStatus = unavailable ? "Unavailable" : missing ? "Partial" : "Complete";
  db.prepare(`
    UPDATE videos SET
      title = COALESCE(?, title),
      published_at = ?,
      broadcast_at = ?,
      duration_seconds = ?,
      duration_formatted = ?,
      description = ?,
      thumbnail_url = ?,
      view_count = ?,
      like_count = ?,
      channel_name = ?,
      video_type = ?,
      is_live = ?,
      collection_date = ?,
      metadata_status = ?,
      raw_metadata = ?,
      last_error = NULL,
      unavailable = ?
    WHERE video_id = ?
  `).run(
    title,
    publishedAt,
    liveStatus && ["is_live", "is_upcoming", "was_live", "post_live"].includes(liveStatus) ? publishedAt : null,
    duration,
    formatDuration(duration),
    description,
    typeof info.thumbnail === "string" ? info.thumbnail : null,
    typeof info.view_count === "number" ? info.view_count : null,
    typeof info.like_count === "number" ? info.like_count : null,
    typeof info.channel === "string" ? info.channel : typeof info.uploader === "string" ? info.uploader : null,
    videoType,
    ["is_live", "is_upcoming", "was_live", "post_live"].includes(liveStatus ?? "") ? 1 : 0,
    runAt,
    metadataStatus,
    JSON.stringify(info),
    unavailable ? 1 : 0,
    videoId,
  );
  db.prepare(`
    INSERT INTO collection_logs(run_at, stage, video_id, status, message)
    VALUES (?, 'metadata', ?, 'success', ?)
  `).run(runAt, videoId, metadataStatus);
}

export async function extractPending(db: DatabaseSync, videoIds: string[], concurrency = 3): Promise<number> {
  return metadataWorker(db, videoIds, concurrency);
}
