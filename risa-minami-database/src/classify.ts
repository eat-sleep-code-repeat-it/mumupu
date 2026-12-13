import type { DatabaseSync } from "node:sqlite";

export interface Classification {
  category: "chromatic_solo" | "harmonica_ewi" | "live_concert" | "livestream" | "shorts" | "other";
  confidence: "high" | "medium" | "low";
  evidence: string;
  manualReview: boolean;
}

export function classifyVideo(title: string, description: string, videoType: string): Classification[] {
  const text = `${title}\n${description}`.toLowerCase();
  const result: Classification[] = [];
  if (videoType === "Short") {
    result.push({ category: "shorts", confidence: "high", evidence: "Video is listed in the Shorts section.", manualReview: false });
  } else if (videoType === "Livestream" || videoType === "Archived livestream") {
    result.push({ category: "livestream", confidence: "high", evidence: "YouTube live-status metadata identified this as live or archived live.", manualReview: false });
  }

  if (/クロマチック|chromatic|ハーモニカ|harmonica/.test(text)) {
    if (/e.?wi|electronic wind instrument/.test(text)) {
      result.push({ category: "harmonica_ewi", confidence: "medium", evidence: "Title or description mentions harmonica and EWI.", manualReview: true });
    } else if (/solo|ソロ|covered by|演奏/.test(text) && !/concert|live|ライブ|duo|duet|feat|with/.test(text)) {
      result.push({ category: "chromatic_solo", confidence: "medium", evidence: "Title or description indicates a solo harmonica performance.", manualReview: true });
    }
  }

  if (/concert|live|ライブ|festival|フェス|公演|stage/.test(text) && !/cocokona|ココだけ|livestream/.test(text)) {
    result.push({ category: "live_concert", confidence: "medium", evidence: "Title or description mentions a concert, stage, festival, or live performance.", manualReview: true });
  }
  if (result.length === 0) {
    result.push({ category: "other", confidence: "medium", evidence: "No confident performance category matched available metadata.", manualReview: true });
  }
  return result;
}

export function runClassifications(db: DatabaseSync): number {
  db.prepare("DELETE FROM classifications").run();
  const rows = db.prepare("SELECT video_id, title, description, video_type FROM videos").all() as Array<{
    video_id: string;
    title: string | null;
    description: string | null;
    video_type: string | null;
  }>;
  const insert = db.prepare(`
    INSERT OR IGNORE INTO classifications(video_id, category, confidence, evidence, source, manual_review)
    VALUES (?, ?, ?, ?, 'rule', ?)
  `);
  let count = 0;
  db.exec("BEGIN");
  try {
    for (const row of rows) {
      for (const item of classifyVideo(row.title ?? "", row.description ?? "", row.video_type ?? "Regular")) {
        insert.run(row.video_id, item.category, item.confidence, item.evidence, item.manualReview ? 1 : 0);
        count += 1;
      }
    }
  } finally {
    db.exec("COMMIT");
  }
  return count;
}
