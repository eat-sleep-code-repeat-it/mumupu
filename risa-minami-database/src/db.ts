import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { DiscoveredVideo } from "./types.js";
import { canonicalUrl, nowIso, shortUrl } from "./utils.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DB_PATH = resolve(root, "database", "risa_minami.db");

function getColumnNames(db: DatabaseSync, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return new Set(rows.map((row) => row.name));
}

function removeLegacyTranslationColumns(db: DatabaseSync): void {
  const videoColumns = getColumnNames(db, "videos");
  for (const column of [
    "title_english",
    "title_chinese",
    "description_english",
    "description_chinese",
    "translation_status",
  ]) {
    if (videoColumns.has(column)) {
      db.exec(`ALTER TABLE videos DROP COLUMN ${column}`);
    }
  }

  const songColumns = getColumnNames(db, "songs");
  if (songColumns.has("title_english") || songColumns.has("title_chinese")) {
    db.exec("PRAGMA foreign_keys = OFF");
    db.exec("BEGIN");
    try {
      db.exec(`
        CREATE TABLE songs_japanese_only (
          song_id INTEGER PRIMARY KEY AUTOINCREMENT,
          title_japanese TEXT,
          composer TEXT,
          original_artist TEXT,
          attribution_status TEXT,
          source_url TEXT
        );
        INSERT INTO songs_japanese_only (
          song_id, title_japanese, composer, original_artist, attribution_status, source_url
        )
        SELECT song_id, title_japanese, composer, original_artist, attribution_status, source_url
        FROM songs;
        DROP TABLE songs;
        ALTER TABLE songs_japanese_only RENAME TO songs;
      `);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    } finally {
      db.exec("PRAGMA foreign_keys = ON");
    }
  }

  const musicianColumns = getColumnNames(db, "musicians");
  if (musicianColumns.has("name_english")) {
    db.exec("ALTER TABLE musicians DROP COLUMN name_english");
  }
}

export function openDatabase(databasePath: string = DB_PATH): DatabaseSync {
  mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS channels (
      channel_id TEXT PRIMARY KEY,
      name TEXT,
      handle TEXT,
      website TEXT,
      updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS videos (
      video_id TEXT PRIMARY KEY,
      title TEXT,
      video_url TEXT NOT NULL,
      short_url TEXT NOT NULL,
      published_at TEXT,
      broadcast_at TEXT,
      duration_seconds INTEGER,
      duration_formatted TEXT,
      description TEXT,
      thumbnail_url TEXT,
      view_count INTEGER,
      like_count INTEGER,
      channel_name TEXT,
      video_type TEXT,
      is_live INTEGER NOT NULL DEFAULT 0,
      collection_date TEXT,
      metadata_status TEXT NOT NULL DEFAULT 'Unavailable',
      source_sections TEXT,
      raw_metadata TEXT,
      last_error TEXT,
      unavailable INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS classifications (
      video_id TEXT NOT NULL,
      category TEXT NOT NULL,
      confidence TEXT NOT NULL,
      evidence TEXT,
      source TEXT NOT NULL,
      manual_review INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(video_id) REFERENCES videos(video_id),
      UNIQUE(video_id, category)
    );
    CREATE TABLE IF NOT EXISTS songs (
      song_id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_japanese TEXT,
      composer TEXT,
      original_artist TEXT,
      attribution_status TEXT,
      source_url TEXT
    );
    CREATE TABLE IF NOT EXISTS video_songs (
      video_id TEXT NOT NULL,
      song_id INTEGER NOT NULL,
      arrangement TEXT,
      is_excerpt INTEGER,
      FOREIGN KEY(video_id) REFERENCES videos(video_id),
      FOREIGN KEY(song_id) REFERENCES songs(song_id),
      UNIQUE(video_id, song_id)
    );
    CREATE TABLE IF NOT EXISTS musicians (
      musician_id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      UNIQUE(name)
    );
    CREATE TABLE IF NOT EXISTS video_musicians (
      video_id TEXT NOT NULL,
      musician_id INTEGER NOT NULL,
      role TEXT,
      instrument TEXT,
      FOREIGN KEY(video_id) REFERENCES videos(video_id),
      FOREIGN KEY(musician_id) REFERENCES musicians(musician_id),
      UNIQUE(video_id, musician_id, role, instrument)
    );
    CREATE TABLE IF NOT EXISTS video_relationships (
      short_video_id TEXT NOT NULL,
      full_video_id TEXT NOT NULL,
      relationship_type TEXT NOT NULL,
      evidence TEXT,
      confidence TEXT,
      FOREIGN KEY(short_video_id) REFERENCES videos(video_id),
      FOREIGN KEY(full_video_id) REFERENCES videos(video_id),
      UNIQUE(short_video_id, full_video_id, relationship_type)
    );
    CREATE TABLE IF NOT EXISTS collection_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_at TEXT NOT NULL,
      stage TEXT NOT NULL,
      video_id TEXT,
      status TEXT NOT NULL,
      message TEXT
    );
  `);
  removeLegacyTranslationColumns(db);
  db.exec("CREATE INDEX IF NOT EXISTS songs_title_japanese_idx ON songs(title_japanese)");
  return db;
}

export function storeDiscovered(db: DatabaseSync, records: DiscoveredVideo[]): number {
  const runAt = nowIso();
  const insert = db.prepare(`
    INSERT INTO videos (
      video_id, title, video_url, short_url, channel_name,
      collection_date, metadata_status, source_sections
    ) VALUES (?, ?, ?, ?, ?, ?, 'Unavailable', ?)
  `);
  const update = db.prepare(`
    UPDATE videos
    SET source_sections = ?, title = COALESCE(title, ?)
    WHERE video_id = ?
  `);
  let inserted = 0;
  db.exec("BEGIN");
  try {
    for (const item of records) {
      const existing = db.prepare("SELECT video_id FROM videos WHERE video_id = ?").get(item.videoId);
      const sections = JSON.stringify(item.sections);
      if (existing) {
        update.run(sections, item.title, item.videoId);
      } else {
        insert.run(
          item.videoId,
          item.title,
          canonicalUrl(item.videoId),
          shortUrl(item.videoId),
          "Risa Minami (南里沙)",
          runAt,
          sections,
        );
        inserted += 1;
      }
    }
  } finally {
    db.exec("COMMIT");
  }
  return inserted;
}

export function pendingVideoIds(db: DatabaseSync, limit?: number): string[] {
  const sql = limit
    ? "SELECT video_id FROM videos WHERE metadata_status IN ('Unavailable', 'Partial') ORDER BY collection_date DESC LIMIT ?"
    : "SELECT video_id FROM videos WHERE metadata_status IN ('Unavailable', 'Partial') ORDER BY collection_date DESC";
  const rows = limit
    ? db.prepare(sql).all(limit) as Array<{ video_id: string }>
    : db.prepare(sql).all() as Array<{ video_id: string }>;
  return rows.map((row) => row.video_id);
}
