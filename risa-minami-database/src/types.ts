import { z } from "zod";

export const RawExtractionSchema = z.record(z.string(), z.unknown());

export const VideoSchema = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().nullable(),
  videoUrl: z.string(),
  shortUrl: z.string(),
  publishedAt: z.string().nullable(),
  broadcastAt: z.string().nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  durationFormatted: z.string().nullable(),
  description: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  viewCount: z.number().int().nonnegative().nullable(),
  likeCount: z.number().int().nonnegative().nullable(),
  channelName: z.string().nullable(),
  videoType: z.enum(["Regular", "Short", "Livestream", "Archived livestream"]),
  isLive: z.boolean(),
  collectionDate: z.string(),
  metadataStatus: z.enum(["Complete", "Partial", "Unavailable"]),
  sourceSections: z.array(z.enum(["videos", "shorts", "streams"])),
  rawMetadata: z.record(z.string(), z.unknown()).nullable(),
  lastError: z.string().nullable(),
  unavailable: z.boolean(),
});

export type VideoRecord = z.infer<typeof VideoSchema>;

export interface DiscoveredVideo {
  videoId: string;
  title: string | null;
  sections: Array<"videos" | "shorts" | "streams">;
}
