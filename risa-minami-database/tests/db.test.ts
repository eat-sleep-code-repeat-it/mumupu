import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("Japanese-only database migration", () => {
  it("removes translation columns while retaining videos, songs, and relationships", () => {
    const directory = mkdtempSync(join(tmpdir(), "risa-db-migration-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "legacy.db");
    const legacy = new DatabaseSync(databasePath);
    legacy.exec(`
      CREATE TABLE videos (
        video_id TEXT PRIMARY KEY,
        title TEXT,
        title_english TEXT,
        title_chinese TEXT,
        description_english TEXT,
        description_chinese TEXT,
        translation_status TEXT
      );
      INSERT INTO videos VALUES ('abcdefghijk', '日本語タイトル', 'English', '中文', 'desc', '说明', 'translated');
      CREATE TABLE songs (
        song_id INTEGER PRIMARY KEY AUTOINCREMENT,
        title_japanese TEXT,
        title_english TEXT,
        title_chinese TEXT,
        composer TEXT,
        original_artist TEXT,
        attribution_status TEXT,
        source_url TEXT,
        UNIQUE(title_japanese, title_english, composer)
      );
      INSERT INTO songs VALUES (1, '同じ曲', 'Same Song', '同一首歌', '作曲者', NULL, 'unverified', NULL);
      INSERT INTO songs VALUES (2, '同じ曲', 'Same Song 2', '同一首歌2', '作曲者', NULL, 'unverified', NULL);
      CREATE TABLE video_songs (
        video_id TEXT NOT NULL,
        song_id INTEGER NOT NULL,
        arrangement TEXT,
        is_excerpt INTEGER,
        FOREIGN KEY(video_id) REFERENCES videos(video_id),
        FOREIGN KEY(song_id) REFERENCES songs(song_id),
        UNIQUE(video_id, song_id)
      );
      INSERT INTO video_songs(video_id, song_id) VALUES ('abcdefghijk', 1), ('abcdefghijk', 2);
      CREATE TABLE musicians (
        musician_id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_english TEXT,
        UNIQUE(name)
      );
      INSERT INTO musicians(name, name_english) VALUES ('演奏者', 'Performer');
    `);
    legacy.close();

    const db = openDatabase(databasePath);
    try {
      const columns = (table: string) =>
        (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>)
          .map((column) => column.name);

      expect(columns("videos")).not.toContain("title_english");
      expect(columns("videos")).not.toContain("translation_status");
      expect(columns("songs")).not.toContain("title_english");
      expect(columns("songs")).not.toContain("title_chinese");
      expect(columns("musicians")).not.toContain("name_english");
      expect(db.prepare("SELECT COUNT(*) AS count FROM videos").get()).toEqual({ count: 1 });
      expect(db.prepare("SELECT COUNT(*) AS count FROM songs").get()).toEqual({ count: 2 });
      expect(db.prepare("SELECT COUNT(*) AS count FROM video_songs").get()).toEqual({ count: 2 });
      expect(db.prepare("SELECT title FROM videos WHERE video_id = ?").get("abcdefghijk"))
        .toEqual({ title: "日本語タイトル" });
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    } finally {
      db.close();
    }
  });
});
