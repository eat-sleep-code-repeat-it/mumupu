import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ReactNode } from "react";

function renderInlineMarkdown(text: string): ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);

  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }

    const link = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (link) {
      return (
        <a
          key={index}
          href={link[2].replace(/\\&/g, "&")}
          target="_blank"
          rel="noreferrer"
          className="text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900"
        >
          {renderInlineMarkdown(link[1])}
        </a>
      );
    }

    return token;
  });
}

function tableCells(line: string): string[] {
  return line.trim().slice(1, -1).split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return tableCells(line).every((cell) => /^:?-{2,}:?$/.test(cell));
}

function getListItem(line: string): { ordered: boolean; text: string } | null {
  const unordered = line.match(/^\s*[-*]\s+(.+)$/);
  if (unordered) {
    return { ordered: false, text: unordered[1] };
  }

  const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
  return ordered ? { ordered: true, text: ordered[1] } : null;
}

function renderMarkdown(markdown: string): ReactNode[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const className =
        level === 1
          ? "mb-4 mt-8 text-3xl font-semibold text-gray-900"
          : level === 2
            ? "mb-3 mt-8 text-2xl font-semibold text-gray-900"
            : "mb-2 mt-6 text-xl font-semibold text-gray-900";
      const content = renderInlineMarkdown(heading[2]);
      blocks.push(
        level === 1 ? (
          <h1 key={index} className={className}>{content}</h1>
        ) : level === 2 ? (
          <h2 key={index} className={className}>{content}</h2>
        ) : (
          <h3 key={index} className={className}>{content}</h3>
        ),
      );
      index += 1;
      continue;
    }

    const nextLine = lines[index + 1]?.trim() ?? "";
    if (line.startsWith("|") && nextLine.startsWith("|") && isTableSeparator(nextLine)) {
      const rows = [tableCells(line)];
      index += 2;
      while (lines[index]?.trim().startsWith("|") && lines[index].trim().endsWith("|")) {
        rows.push(tableCells(lines[index]));
        index += 1;
      }

      const [headers = [], ...bodyRows] = rows;
      blocks.push(
        <div key={index} className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-gray-300">
                {headers.map((header, cellIndex) => (
                  <th key={cellIndex} className="px-3 py-2 font-semibold text-gray-900">
                    {renderInlineMarkdown(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-gray-200">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-3 py-2 text-gray-700">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const listItem = getListItem(line);
    if (listItem) {
      const items = [listItem.text];
      index += 1;
      while (index < lines.length) {
        const nextItem = getListItem(lines[index].trim());
        if (!nextItem || nextItem.ordered !== listItem.ordered) {
          break;
        }
        items.push(nextItem.text);
        index += 1;
      }

      const listClassName = listItem.ordered
        ? "my-3 list-decimal space-y-1 pl-6 text-gray-700"
        : "my-3 list-disc space-y-1 pl-6 text-gray-700";
      const renderedItems = items.map((item, itemIndex) => (
        <li key={itemIndex}>{renderInlineMarkdown(item)}</li>
      ));
      blocks.push(
        listItem.ordered ? (
          <ol key={index} className={listClassName}>{renderedItems}</ol>
        ) : (
          <ul key={index} className={listClassName}>{renderedItems}</ul>
        ),
      );
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim()) {
      const next = lines[index].trim();
      if (
        /^(#{1,3})\s+/.test(next)
        || getListItem(next)
        || (
          next.startsWith("|")
          && (lines[index + 1]?.trim().startsWith("|") ?? false)
          && isTableSeparator(lines[index + 1].trim())
        )
      ) {
        break;
      }
      paragraph.push(next);
      index += 1;
    }
    blocks.push(
      <p key={index} className="my-3 leading-7 text-gray-700">
        {renderInlineMarkdown(paragraph.join(" "))}
      </p>,
    );
  }

  return blocks;
}

export default async function NaokoTakeuchiVideosPage() {
  const markdown = await readFile(
    path.join(process.cwd(), "famous-players", "Naoko_Takeuchi_Videos.md"),
    "utf8",
  );

  return (
    <main className="h-full overflow-y-auto bg-white px-4 py-6 sm:px-8 sm:py-10">
      <article className="mx-auto max-w-5xl">
        {renderMarkdown(markdown)}
      </article>
    </main>
  );
}
