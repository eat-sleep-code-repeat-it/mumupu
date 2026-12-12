import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type FamousPlayerMenuItem = {
  id: string;
  label: string;
};

type FamousPlayerFile = FamousPlayerMenuItem & {
  fileName: string;
};

const famousPlayersDirectory = path.join(process.cwd(), "famous-players");
const numberedMarkdownFile = /^(\d+)_.*\.md$/i;

async function getFamousPlayerFiles(): Promise<FamousPlayerFile[]> {
  const entries = await readdir(famousPlayersDirectory, { withFileTypes: true });
  const players = entries.flatMap((entry) => {
    const match = entry.name.match(numberedMarkdownFile);
    if (!entry.isFile() || !match) {
      return [];
    }

    return [{
      id: match[1],
      fileName: entry.name,
      label:
        entry.name
          .replace(/^\d+_/, "")
          .replace(/\.md$/i, "")
          .replace(/_+/g, " ")
          .trim() || entry.name,
    }];
  });

  players.sort((left, right) =>
    left.id.localeCompare(right.id, undefined, { numeric: true })
      || left.fileName.localeCompare(right.fileName),
  );

  const ids = new Set<string>();
  for (const player of players) {
    if (ids.has(player.id)) {
      throw new Error(`Multiple famous-player Markdown files use the prefix "${player.id}_".`);
    }
    ids.add(player.id);
  }

  return players;
}

export async function listFamousPlayers(): Promise<FamousPlayerMenuItem[]> {
  const players = await getFamousPlayerFiles();
  return players.map(({ id, label }) => ({ id, label }));
}

export async function readFamousPlayerMarkdown(id: string) {
  if (!/^\d+$/.test(id)) {
    return null;
  }

  const player = (await getFamousPlayerFiles()).find((entry) => entry.id === id);
  if (!player) {
    return null;
  }

  return {
    player,
    markdown: await readFile(path.join(famousPlayersDirectory, player.fileName), "utf8"),
  };
}
