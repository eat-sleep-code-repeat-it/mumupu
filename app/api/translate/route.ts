import { NextResponse } from "next/server";
import { combineSvgPages } from "@/lib/svg-pages";
import { translateToSvgPages } from "@/lib/translate";

export async function POST(request: Request) {
  const input = await request.text();
  const pages = translateToSvgPages(input);
  const svg = pages[0];
  const exportSvg = pages.length === 1 ? svg : combineSvgPages(pages);

  return NextResponse.json({ svg, pages, exportSvg });
}
