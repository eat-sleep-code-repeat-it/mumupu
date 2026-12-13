import { describe, expect, it } from "vitest";
import { classifyVideo } from "../src/classify.js";
import { extractSongCandidate } from "../src/enrich.js";

describe("classification", () => {
  it("classifies a Shorts record", () => {
    expect(classifyVideo("A short", "Short performance", "Short")[0].category).toBe("shorts");
  });

  it("classifies a livestream archive", () => {
    expect(classifyVideo("Talk broadcast", "Archived live", "Archived livestream")[0].category).toBe("livestream");
  });

  it("extracts a song title candidate without inventing a composer", () => {
    expect(extractSongCandidate("Amazing Grace / 作曲者")).toBe("Amazing Grace");
    expect(extractSongCandidate("ランダムな告知")).toBeNull();
  });
});
