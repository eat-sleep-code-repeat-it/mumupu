import { readFile } from "node:fs/promises";
import path from "node:path";
import RisaMinamiClient, {
  type RisaVideo,
} from "./risa-minami-client";

export const metadata = {
  title: "Risa Minami Video Database",
};

export const dynamic = "force-dynamic";

export default async function RisaMinamiPage() {
  let videos: RisaVideo[] = [];
  let readError: string | null = null;

  try {
    const json = await readFile(
      path.join(
        process.cwd(),
        "risa-minami-database",
        "exports",
        "all_videos.json",
      ),
      "utf8",
    );
    videos = JSON.parse(json) as RisaVideo[];
  } catch (error) {
    readError =
      error instanceof Error
        ? error.message
        : "The Risa Minami export is not available yet.";
  }

  return <RisaMinamiClient videos={videos} readError={readError} />;
}
