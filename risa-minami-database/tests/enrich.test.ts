import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.js";
import { runSongEnrichment } from "../src/enrich.js";

describe("song enrichment", () => {
  it("does not add duplicate Japanese song records on repeated updates", () => {
    const db = openDatabase(":memory:");
    try {
      db.prepare(`
        INSERT INTO videos(video_id, title, video_url, short_url)
        VALUES (?, ?, ?, ?)
      `).run("abcdefghijk", "Song Title / Artist", "https://youtube.com/watch?v=abcdefghijk", "https://youtu.be/abcdefghijk");
      db.prepare(`
        INSERT INTO classifications(video_id, category, confidence, source)
        VALUES (?, 'chromatic_solo', 'high', 'test')
      `).run("abcdefghijk");

      expect(runSongEnrichment(db)).toBe(1);
      expect(runSongEnrichment(db)).toBe(0);
      expect(db.prepare("SELECT COUNT(*) AS count FROM songs").get()).toEqual({ count: 1 });
      expect(db.prepare("SELECT COUNT(*) AS count FROM video_songs").get()).toEqual({ count: 1 });
    } finally {
      db.close();
    }
  });
});
