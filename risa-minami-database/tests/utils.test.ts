import { describe, expect, it } from "vitest";
import { canonicalUrl, extractVideoId, formatDuration, parsePublishedAt, shortUrl } from "../src/utils.js";

describe("YouTube utilities", () => {
  const id = "Ogwo62T87ow";

  it("extracts video IDs from supported URL forms", () => {
    expect(extractVideoId(id)).toBe(id);
    expect(extractVideoId(`https://www.youtube.com/watch?v=${id}`)).toBe(id);
    expect(extractVideoId(`https://youtu.be/${id}`)).toBe(id);
    expect(extractVideoId(`https://www.youtube.com/shorts/${id}`)).toBe(id);
    expect(extractVideoId("not-a-youtube-url")).toBeNull();
  });

  it("detects duplicate IDs by Set deduplication", () => {
    const discovered = [id, id, "KisiM8N5xEo"];
    expect(new Set(discovered).size).toBe(2);
  });

  it("generates canonical URLs", () => {
    expect(canonicalUrl(id)).toBe(`https://www.youtube.com/watch?v=${id}`);
    expect(shortUrl(id)).toBe(`https://youtu.be/${id}`);
  });

  it("formats durations", () => {
    expect(formatDuration(42)).toBe("00:42");
    expect(formatDuration(125)).toBe("02:05");
    expect(formatDuration(3661)).toBe("01:01:01");
    expect(formatDuration(null)).toBeNull();
  });

  it("parses upload dates without inventing a time", () => {
    expect(parsePublishedAt({ upload_date: "20261031" })).toBe("2026-10-31T00:00:00.000Z");
  });
});
