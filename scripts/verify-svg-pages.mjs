import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { combineSvgPages, splitJianpuSvgPages } from "../lib/svg-pages.ts";
import { translateToSvgPages } from "../lib/translate.ts";

const pageOne = '<svg width="1000" height="1415" viewBox="0 0 1000 1415"><defs><g id="glyph"><path d="M0 0"/></g></defs><use xlink:href="#glyph"/></svg>';
const pageTwo = '<svg width="1000" height="1415" viewBox="0 0 1000 1415"><defs><g id="glyph"><path d="M1 1"/></g></defs><use xlink:href="#glyph"/></svg>';
const combined = combineSvgPages([pageOne, pageTwo]);
const pages = [...combined.matchAll(/<svg x="0" y="\d+" width="1000" height="1415" viewBox="0 0 1000 1415">([\s\S]*?)<\/svg>/g)];

assert.equal(pages.length, 2, "both score pages should be included");
assert.equal(pages[0][1], pageOne.slice(pageOne.indexOf(">") + 1, pageOne.lastIndexOf("</svg>")), "page one should remain unchanged");
assert.equal(pages[1][1], '<defs><g id="fenye-page-1-glyph"><path d="M1 1"/></g></defs><use xlink:href="#fenye-page-1-glyph"/>', "page two references should use page-local IDs");
assert.match(combined, /width="1000" height="2830" viewBox="0 0 1000 2830"/, "combined export should stack page-sized viewports");
assert.deepEqual(
  splitJianpuSvgPages(`${pageOne}[fenye]${pageTwo}`),
  [pageOne, pageTwo],
  "fenye delimiters should return separate SVG pages",
);
assert.deepEqual(
  splitJianpuSvgPages('<svg><use code="1&dy" title="already &amp; escaped"/></svg>'),
  ['<svg><use code="1&amp;dy" title="already &amp; escaped"/></svg>'],
  "SVG ampersands should be escaped without changing existing entities",
);

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const example = await readFile(path.join(workspaceRoot, "public", "fanqie", "003-沉思.jps"), "utf8");
const renderedPages = translateToSvgPages(example);
assert.equal(renderedPages.length, 3, "each [fenye] marker should start a new rendered page");
assert.equal(new Set(renderedPages).size, 3, "each marked section should render its own score page");
assert.ok(renderedPages.every((page) => page.includes('xlink:href="#shuzi_b_')), "every page should retain its notation");
assert.ok(renderedPages.every((page) => page.includes("沉思")), "page headers should be retained after each break");
assert.match(combineSvgPages(renderedPages), /height="4245" viewBox="0 0 1000 4245"/, "all marked pages should be included in stacked export");

const liangxiao = await readFile(path.join(workspaceRoot, "public", "何家义改编版", "良宵-D.jps"), "utf8");
const liangxiaoPages = translateToSvgPages(liangxiao);
assert.equal(liangxiaoPages.length, 2, "良宵-D should retain its existing two-page layout");
assert.ok(liangxiaoPages.every((page) => page.includes('xlink:href="#shuzi_b_')), "良宵-D should retain notation on both pages");
assert.ok(liangxiaoPages.every((page) => page.includes("良宵")), "良宵-D should retain its title on both pages");

console.log("Verified fenye rendering and stacked SVG export for both multi-page examples.");
