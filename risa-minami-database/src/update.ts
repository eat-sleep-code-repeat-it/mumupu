import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openDatabase, storeDiscovered, pendingVideoIds } from "./db.js";
import { discoverVideos, extractPending } from "./youtube.js";
import { runClassifications } from "./classify.js";
import { runSongEnrichment } from "./enrich.js";
import { generateOutputs } from "./exports.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function updateReadme(report: ReturnType<typeof generateOutputs>, discovered: number, attempted: number): void {
  const readmePath = resolve(root, "README.md");
  let text = readFileSync(readmePath, "utf8");
  text = text.replace(/- \*\*Collection date:\*\* .*/, `- **Collection date:** ${new Date().toISOString()}`);
  text = text.replace(
    /- \*\*Collection method:\*\* .*/,
    "- **Collection method:** TypeScript + youtube-dl-exec/yt-dlp enumeration across `/videos`, `/shorts`, and `/streams`",
  );
  text = text.replace(
    /- \*\*Accessible video count:\*\* .*/,
    `- **Accessible video count:** ${report.total} unique IDs discovered by enumeration; ${discovered} IDs found in this run`,
  );
  text = text.replace(
    /- \*\*State:\*\* .*/,
    `- **State:** Metadata pending attempts: ${attempted}; complete metadata: ${report.complete} of ${report.total}`,
  );
  writeFileSync(readmePath, text, "utf8");
}

async function main(): Promise<void> {
  const sampleArg = process.argv.find((arg) => arg === "--sample");
  const sampleIndex = sampleArg ? process.argv.indexOf("--sample") + 1 : -1;
  const sample = sampleIndex > 0 ? Number(process.argv[sampleIndex]) : undefined;
  const batchArg = process.argv.find((arg) => arg === "--batch");
  const batchIndex = batchArg ? process.argv.indexOf("--batch") + 1 : -1;
  const batch = batchIndex > 0 ? Number(process.argv[batchIndex]) : 25;
  const batchLimit = sample ?? batch;
  const db = openDatabase();
  try {
    db.prepare(`
      INSERT OR REPLACE INTO channels(channel_id, name, handle, website, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      "UCRRYibxa_JZC60aGOMj_JNw",
      "南里沙",
      "@minamirisa",
      "https://minamirisa.com/",
      new Date().toISOString(),
    );

    const discovered = await discoverVideos(sample);
    const inserted = storeDiscovered(db, discovered);
    const pending = pendingVideoIds(db, batchLimit);
    const attempted = await extractPending(db, pending);
    const classifications = runClassifications(db);
    const songs = runSongEnrichment(db);
    const report = generateOutputs(db);
    const pendingRemaining = pendingVideoIds(db).length;
    updateReadme(report, discovered.length, attempted);

    console.log(JSON.stringify({
      discovered: discovered.length,
      newRecords: inserted,
      pendingMetadataAttempted: attempted,
      pendingMetadataRemaining: pendingRemaining,
      classifications,
      songsAdded: songs,
      ...report,
    }, null, 2));
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
