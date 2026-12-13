import { randomUUID } from "node:crypto";

export function extractVideoId(value: string): string | null {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
  return match?.[1] ?? null;
}

export function canonicalUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function shortUrl(videoId: string): string {
  return `https://youtu.be/${videoId}`;
}

export function formatDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return hours
    ? `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
    : `${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function parsePublishedAt(info: Record<string, unknown>): string | null {
  for (const key of ["timestamp", "release_timestamp"]) {
    const value = info[key];
    if (typeof value === "number") {
      return new Date(value * 1000).toISOString();
    }
  }
  const uploadDate = info.upload_date;
  if (typeof uploadDate === "string" && /^\d{8}$/.test(uploadDate)) {
    const date = `${uploadDate.slice(0, 4)}-${uploadDate.slice(4, 6)}-${uploadDate.slice(6, 8)}T00:00:00.000Z`;
    return date;
  }
  return null;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function runId(): string {
  return randomUUID();
}
