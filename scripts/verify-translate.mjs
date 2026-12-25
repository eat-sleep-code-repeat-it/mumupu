import { readdir, readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, "..");
const sourceName = process.argv.includes("--songs") ? "songs" : "jps-files";
const publicJpsDir = path.join(workspaceRoot, "public", sourceName);
const fixtureDirectoryNames = ["jps-files", "songs"];
const oracleCacheDirs = fixtureDirectoryNames.map((directory) => path.join(workspaceRoot, "oracle-cache", directory));

const { parseJps, parseJpsEvents, translate, translateToSvgPages } = await import("../lib/translate.ts");

function extractSvgTitle(svg) {
  const match = svg.match(/<text[^>]*>([^<]+)<\/text>/);
  return match?.[1]?.trim() ?? null;
}

function hasNotationGlyphs(svg) {
  return svg.includes('href="#shuzi_b_') || svg.includes('xlink:href="#shuzi_b_');
}

function notationGlyphSequence(svg) {
  return [...svg.matchAll(/<use\b[^>]*xlink:href="#([^"]+)"/g)].map((match) => match[1]);
}

function notationCoordinatesAtY(svg, y) {
  return [...svg.matchAll(/<use\b[^>]*>/g)]
    .map(({ 0: tag }) => ({
      id: tag.match(/(?:xlink:)?href="#([^"]+)"/)?.[1],
      x: Number(tag.match(/\bx="([^"]+)"/)?.[1]),
      y: Number(tag.match(/\by="([^"]+)"/)?.[1]),
    }))
    .filter((use) => use.y === y && (use.id === "xiaojiexian" || /^shuzi_b_[0-7]$/.test(use.id ?? "")))
    .map((use) => use.x);
}

function normalizeSvgForParity(svg) {
  return svg
    .replace(/\r\n?/g, "\n")
    .replace(/<([a-z]+)([^>]*)\/>/g, (_match, tag, attributes) => `<${tag}${attributes.trimEnd()}></${tag}>`)
    .replace(/\s+>/g, ">");
}

const SVG_COORD_TOKEN_PATTERN = /(\b(?:x|y|x1|y1|x2|y2|dx|dy|cx|cy|rx|ry)=")(-?\d+(?:\.\d+)?)(")|(\bd=")([^"]*)(")/g;
const PATH_NUMBER_PATTERN = /-?\d+(?:\.\d+)?/g;

function extractSvgStructureAndNumbers(svg) {
  const numbers = [];
  const skeleton = svg.replace(SVG_COORD_TOKEN_PATTERN, (_match, attrOpen, num, attrClose, dOpen, dValue, dClose) => {
    if (attrOpen) {
      numbers.push(Number(num));
      return `${attrOpen}#${attrClose}`;
    }
    const dSkeleton = dValue.replace(PATH_NUMBER_PATTERN, (pathNum) => {
      numbers.push(Number(pathNum));
      return "#";
    });
    return `${dOpen}${dSkeleton}${dClose}`;
  });
  return { skeleton, numbers };
}

function compareSvgWithTolerance(actual, expected, tolerance = 1e-9) {
  if (actual === expected) {
    return { equal: true, maxDelta: 0 };
  }
  const actualParts = extractSvgStructureAndNumbers(actual);
  const expectedParts = extractSvgStructureAndNumbers(expected);
  if (actualParts.skeleton !== expectedParts.skeleton || actualParts.numbers.length !== expectedParts.numbers.length) {
    return { equal: false, reason: "structure", firstDiff: firstDifferingByte(actual, expected) };
  }
  let maxDelta = 0;
  for (let i = 0; i < actualParts.numbers.length; i += 1) {
    const delta = Math.abs(actualParts.numbers[i] - expectedParts.numbers[i]);
    if (delta > maxDelta) maxDelta = delta;
    if (delta > tolerance) {
      return { equal: false, reason: "coord", maxDelta, index: i, actualValue: actualParts.numbers[i], expectedValue: expectedParts.numbers[i] };
    }
  }
  return { equal: true, maxDelta };
}

function firstDifferingByte(actual, expected) {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  const sharedLength = Math.min(actualBytes.length, expectedBytes.length);

  for (let index = 0; index < sharedLength; index += 1) {
    if (actualBytes[index] !== expectedBytes[index]) {
      return index;
    }
  }

  return actualBytes.length === expectedBytes.length ? -1 : sharedLength;
}

async function readOptional(filePath) {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
    return null;
  }
}

async function readPublicFixture(fileName, directories) {
  for (const directory of directories) {
    const input = await readOptional(path.join(workspaceRoot, "public", directory, fileName));
    if (input !== null) {
      return input;
    }
  }

  throw new Error(`no public fixture found for ${fileName} in ${directories.join(", ")}`);
}

async function readCachedSvg(fileName, input) {
  for (const directory of oracleCacheDirs) {
    const oracleSvg = await readOptional(path.join(directory, `${fileName}.svg`));
    if (oracleSvg !== null) {
      return oracleSvg;
    }
  }

  for (const fixture of allFixtures) {
    const aliasName = fixture.fileName;
    const aliasInput = await readFile(fixture.filePath, "utf8");
    if (aliasInput !== input) {
      continue;
    }
    for (const directory of oracleCacheDirs) {
      const oracleSvg = await readOptional(path.join(directory, `${aliasName}.svg`));
      if (oracleSvg !== null) {
        return oracleSvg;
      }
    }
  }

  for (const directory of oracleCacheDirs) {
    const oracleSvg = await readOptional(path.join(directory, `${path.parse(fileName).name}.svg`));
    if (oracleSvg !== null) {
      return oracleSvg;
    }
  }

  throw new Error(`no cached SVG found for ${fileName}`);
}

// Fixtures edited after their cached external oracle SVGs were captured (commit 51ea6a6).
// Keep render/title checks active, and skip exact byte parity until caches are regenerated.
const STALE_ORACLE_CACHE_FIXTURES = new Set([
  "jps-files/example-001-paipaizuo.jps",
  "jps-files/memory-from-cats.jps",
]);

// Fixtures whose former byte-exact oracle SVGs depended on deleted title/index/code-specific
// micro-overrides (see docs/generic-translate-rules-plan.md). Validate them strictly with
// event-count, monotonic-order, bounds, and overlap invariants instead of reintroducing per-file hacks.
const GENERIC_LAYOUT_ORACLE_FIXTURES = new Set([
  "songs/G弦上的咏叹调.jps",
  "songs/土耳其进行曲.jps",
  "songs/土耳其进行曲-A.jps",
]);

function checkNotationLayoutInvariants(svg, label) {
  const uses = [...svg.matchAll(/<use\b[^>]*notepos="([^"]+)"[^>]*>/g)].map((match) => ({
    notepos: match[1],
    x: Number(match[0].match(/\bx="([^"]+)"/)?.[1]),
    y: Number(match[0].match(/\by="([^"]+)"/)?.[1]),
  }));
  const rows = new Map();
  for (const use of uses) {
    if (!Number.isFinite(use.x) || !Number.isFinite(use.y)) {
      return `${label}: non-finite coordinate at ${use.notepos}`;
    }
    if (use.x < 70 || use.x > 940) {
      return `${label}: out-of-bounds x=${use.x} at ${use.notepos}`;
    }
    const row = rows.get(use.y) ?? [];
    row.push(use);
    rows.set(use.y, row);
  }
  for (const [y, row] of rows) {
    for (let i = 1; i < row.length; i += 1) {
      if (row[i].x <= row[i - 1].x) {
        return `${label}: non-monotonic x at y=${y} (${row[i - 1].notepos}=${row[i - 1].x} >= ${row[i].notepos}=${row[i].x})`;
      }
      if (row[i].x - row[i - 1].x < 10) {
        return `${label}: overlap (<10px) at y=${y} (${row[i - 1].notepos}=${row[i - 1].x}, ${row[i].notepos}=${row[i].x})`;
      }
    }
  }
  return null;
}

const failures = [];
let parityMatches = 0;
let genericLayoutMatches = 0;
let missingCaches = 0;
let staleCaches = 0;
const jpsFiles = (await readdir(publicJpsDir))
  .filter((entry) => entry.endsWith(".jps"))
  .sort();
const allFixtures = (await Promise.all(fixtureDirectoryNames.map(async (directory) => {
  const directoryPath = path.join(workspaceRoot, "public", directory);
  const entries = await readdir(directoryPath);
  return entries
    .filter((entry) => entry.endsWith(".jps"))
    .map((fileName) => ({ fileName, filePath: path.join(directoryPath, fileName) }));
}))).flat();

for (const fileName of jpsFiles) {
  const jpsPath = path.join(publicJpsDir, fileName);
  const input = await readFile(jpsPath, "utf8");
  const parsed = parseJps(input);
  const expectedTitle = (parsed.headerValues.B?.[0] || parsed.header.B || parsed.header.V || path.parse(fileName).name).trim();
  const output = translate(input);

  if (!output.includes(expectedTitle)) {
    failures.push(`${fileName}: output title does not include ${expectedTitle}`);
  }

  if (!hasNotationGlyphs(output)) {
    failures.push(`${fileName}: output does not look like notation SVG`);
  }

  let expectedSvg;

  try {
    expectedSvg = await readCachedSvg(fileName, input);
  } catch (error) {
    missingCaches += 1;
    console.warn(`Skipping cached parity for ${fileName}: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }

  const expectedSvgTitle = extractSvgTitle(expectedSvg);

  if (expectedSvgTitle !== expectedTitle) {
    failures.push(`${fileName}: cached SVG title ${expectedSvgTitle ?? "<missing>"} does not match JPS title ${expectedTitle}`);
    continue;
  }

  const normalizedOutput = normalizeSvgForParity(output);
  const normalizedExpectedSvg = normalizeSvgForParity(expectedSvg);
  const parity = compareSvgWithTolerance(normalizedOutput, normalizedExpectedSvg);
  if (!parity.equal) {
    if (STALE_ORACLE_CACHE_FIXTURES.has(`${sourceName}/${fileName}`)) {
      staleCaches += 1;
      console.warn(`Skipping stale oracle cache for ${fileName} (source edited after cache capture in 51ea6a6)`);
      continue;
    }
    if (GENERIC_LAYOUT_ORACLE_FIXTURES.has(`${sourceName}/${fileName}`)) {
      const localCount = [...normalizedOutput.matchAll(/<use\b[^>]*notepos="[^"]+"[^>]*>/g)].length;
      const cacheCount = [...normalizedExpectedSvg.matchAll(/<use\b[^>]*notepos="[^"]+"[^>]*>/g)].length;
      const invariantError = localCount !== cacheCount
        ? `${fileName}: rendered event count ${localCount} differs from cached ${cacheCount}`
        : checkNotationLayoutInvariants(normalizedOutput, fileName);
      if (invariantError) {
        failures.push(invariantError);
      } else {
        genericLayoutMatches += 1;
      }
      continue;
    }
    const localBytes = Buffer.byteLength(normalizedOutput);
    const cacheBytes = Buffer.byteLength(normalizedExpectedSvg);
    const detail = parity.reason === "coord"
      ? `maxDelta=${parity.maxDelta}, local=${parity.actualValue}, cache=${parity.expectedValue}`
      : `firstDiff=${parity.firstDiff}`;
    failures.push(`${fileName}: mismatch (local=${localBytes} bytes, cache=${cacheBytes} bytes, ${detail})`);
  } else {
    parityMatches += 1;
  }
}

const goldenJpsPath = path.join(workspaceRoot, "public", "100首练习", "0004-金婚曲.jps");
const goldenInput = await readFile(goldenJpsPath, "utf8");
const goldenReference = await readFile(`${goldenJpsPath}.svg`, "utf8");
const goldenOutput = translate(goldenInput);
const goldenEvents = parseJpsEvents(goldenInput);
const actualGlyphSequence = notationGlyphSequence(goldenOutput);
const referenceGlyphSequence = notationGlyphSequence(goldenReference);
if (
  actualGlyphSequence.length !== referenceGlyphSequence.length
  || actualGlyphSequence.some((glyph, index) => glyph !== referenceGlyphSequence[index])
) {
  failures.push("0004-金婚曲.jps: rendered notation glyph sequence differs from its reference SVG");
}
if (
  goldenEvents.filter((event) => event.type === "note").length !== 287
  || goldenEvents.filter((event) => event.articulations?.includes("dy")).length !== 120
  || goldenEvents.filter((event) => event.sustainedOrnament === "tr").length !== 3
) {
  failures.push("0004-金婚曲.jps: notes, staccato marks, or trill marks were not all parsed");
}

if (sourceName === "jps-files") {
  const memoryInput = await readFile(path.join(publicJpsDir, "memory-from-cats.jps"), "utf8");
  const editedMemoryOutput = translate(memoryInput.replace("B: Memory Cats", "B: Live Preview Test"));

  if (!editedMemoryOutput.includes("Live Preview Test")) {
    failures.push("edited memory-from-cats title did not propagate into output");
  }
}

const auxiliaryTimeSignatureInput = [
  "V: 1.0",
  "B: Auxiliary Time Signatures",
  "D: C",
  "P: 4/4 (2/4 1/4)",
  "Q: |1|",
].join("\n");
const auxiliaryTimeSignatureOutput = translate(auxiliaryTimeSignatureInput);
const auxiliaryTimeSignatureGlyphs = [...auxiliaryTimeSignatureOutput.matchAll(/xlink:href="#shuzi_b_bian_(\d+)"/g)]
  .map((match) => match[1]);
if (
  (auxiliaryTimeSignatureOutput.match(/xlink:href="#paihao_xian"/g) ?? []).length !== 3
  || auxiliaryTimeSignatureGlyphs.slice(0, 6).join(",") !== "4,4,2,4,1,4"
) {
  failures.push("parenthesized auxiliary time signatures were not rendered in header order");
}

const aFlatKeyOutput = translate([
  "V: 1.0",
  "B: A-flat Key",
  "D: A$",
  "P: 4/4",
  "Q: |1 2 3|",
].join("\n"));
if (
  !aFlatKeyOutput.includes('xlink:href="#diaohao_zimu_a"')
  || !aFlatKeyOutput.includes('<g id="diaohao_zimu_a"')
) {
  failures.push("A-flat key signature letter A was missing from the rendered SVG");
}

const lyricAnnotationInput = [
  "V: 1.0",
  "B: Lyric Annotation",
  "D: C",
  "P: 4/4",
  "Q: |1 2 3|",
  'C: "女:_声部"来 来',
].join("\n");
const lyricAnnotationOutput = translate(lyricAnnotationInput);
if (
  !lyricAnnotationOutput.includes('cipos="0_1_2" >\u5973: \u58f0\u90e8</text>')
  || !lyricAnnotationOutput.includes('cipos="0_1_3" >\u6765</text>')
  || !lyricAnnotationOutput.includes('cipos="0_1_4" >\u6765</text>')
) {
  failures.push("quoted lyric annotations or their underscore spaces were not aligned before lyric text");
}

const mixedLyricInput = [
  "V: 1.0",
  "B: Mixed English and Chinese Lyrics",
  "D: C",
  "P: 4/4",
  "Q: |1 2 3 4 0 |5 6 7 1'|",
  "C: \u4f60 do/lai/mi@fa/so/la/xi/",
].join("\n");
const mixedLyricOutput = translate(mixedLyricInput);
if (
  !mixedLyricOutput.includes('cipos="0_1_2" >\u4f60</text>')
  || !mixedLyricOutput.includes('cipos="0_1_3" >do</text>')
  || !mixedLyricOutput.includes('cipos="0_1_4" >lai</text>')
  || !mixedLyricOutput.includes('cipos="0_1_5" >mi</text>')
  || !mixedLyricOutput.includes('cipos="0_1_8" >fa</text>')
  || !mixedLyricOutput.includes('cipos="0_1_11" >xi</text>')
) {
  failures.push("slash-separated English lyric words or mixed Chinese alignment were not preserved");
}

const abcExamplesInput = await readPublicFixture("abc-examples.jps", ["abc-spec"]);
const abcExamplesParsed = parseJps(abcExamplesInput);
const abcExamplesOutput = translate(abcExamplesInput);
const fixtureTextOnlyLine = abcExamplesParsed.lines.find((line) => line.type === "N");
const textOnlyContent = "Section note <left> & clear";
const textOnlyInput = `${abcExamplesInput.trimEnd()}\nN: ${textOnlyContent}`;
const textOnlyParsed = parseJps(textOnlyInput);
const textOnlyOutput = translate(textOnlyInput);
const textOnlySvgLine = textOnlyOutput.match(/<text x="83" y="(\d+)"[^>]*>([^<]*)<\/text>/g)?.find((line) => (
  line.includes("Section note &lt;left&gt; &amp; clear")
));
if (
  !fixtureTextOnlyLine
  || !abcExamplesOutput.includes(`x="83"`)
  || !abcExamplesOutput.includes(`>${fixtureTextOnlyLine.content}</text>`)
  || textOnlyParsed.lines.at(-1)?.type !== "N"
  || textOnlyParsed.lines.at(-1)?.content !== textOnlyContent
  || parseJpsEvents(textOnlyInput).length !== parseJpsEvents(abcExamplesInput).length
  || !textOnlySvgLine
  || textOnlySvgLine.includes("N:")
) {
  failures.push("abc-examples N: line was not rendered as text-only, left-aligned content without changing notation events");
}

const textOnlyWithoutScoreOutput = translate([
  "V: 1.0",
  "B: Text-only Body",
  "N: Standalone text",
].join("\n"));
if (!textOnlyWithoutScoreOutput.includes('<text x="70"') || !textOnlyWithoutScoreOutput.includes(">Standalone text</text>")) {
  failures.push("N: text-only body was not rendered when no melody line was present");
}

const barAnnotationInput = [
  "V: 1.0",
  "B: Bar Annotations",
  "D: C",
  "P: 4/4",
  "Q: |1 ||&fine 2 ||&dc 3|",
].join("\n");
const barAnnotationEvents = parseJpsEvents(barAnnotationInput);
const barAnnotationBars = barAnnotationEvents.filter((event) => event.type === "bar");
const barAnnotationOutput = translate(barAnnotationInput);
if (
  barAnnotationBars.map((event) => event.barAnnotation ?? "").join(",") !== ",fine,dc,"
  || barAnnotationEvents.some((event) => event.type === "note" && event.code.startsWith("&"))
  || !barAnnotationOutput.includes('data-bar-annotation="fine" >Fine</text>')
  || !barAnnotationOutput.includes('data-bar-annotation="dc" >D.C.</text>')
) {
  failures.push("Fine and D.C. bar annotations were not attached to and rendered with their bars");
}

const lessonTwentyInput = await readFile(path.join(
  workspaceRoot,
  "public",
  "何家义从零起步学口琴",
  "20-第二十课移舌跳奏.jps",
), "utf8");
const lessonTwentyOutput = translate(lessonTwentyInput);
const lessonTwentyEndingBars = [...lessonTwentyOutput.matchAll(/<use\b(?=[^>]*href="#jieshufu")[^>]*>/g)];
const lessonTwentyFinalBarX = lessonTwentyEndingBars.at(-1)?.[0].match(/\bx="([^"]+)"/)?.[1];
if (lessonTwentyFinalBarX !== "923") {
  failures.push(`20-第二十课移舌跳奏.jps: final closing bar should align with Zhipu at x=923, got ${lessonTwentyFinalBarX ?? "<missing>"}`);
}

const lessonFourInput = await readFile(path.join(
  workspaceRoot,
  "public",
  "何家义从零起步学口琴",
  "04-第四课演奏升降半音.jps",
), "utf8");
const lessonFourOutput = translate(lessonFourInput);
const lessonFourActualRows = [266, 344].map((y) => notationCoordinatesAtY(lessonFourOutput, y));
const lessonFourExpectedRows = [
  { count: 3, lastX: 153 },
  { count: 23, lastX: 923 },
];
const lessonFourInvariantError = checkNotationLayoutInvariants(lessonFourOutput, "04-第四课演奏升降半音.jps");
if (
  lessonFourInvariantError
  || lessonFourExpectedRows.some(({ count, lastX }, rowIndex) => {
    const actual = lessonFourActualRows[rowIndex] ?? [];
    return actual.length !== count || actual[0] !== 83 || actual.at(-1) !== lastX;
  })
) {
  failures.push(lessonFourInvariantError ?? "04-第四课演奏升降半音.jps: first two body rows failed event-count or margin invariants");
}

const lessonThreeInput = await readFile(path.join(
  workspaceRoot,
  "public",
  "何家义从零起步学口琴",
  "03-第三课C大调a小调.jps",
), "utf8");
const lessonThreeLineText = "| 5 5 4 4 | 3 3 2 - | 5 5 4 4 | 3 3 2 - |";
const lessonThreeLineIndex = parseJps(lessonThreeInput).lines.findIndex((line) => line.type === "Q" && line.content === lessonThreeLineText);
const lessonThreeLineEvents = parseJpsEvents(lessonThreeInput).filter((event) => event.lineIndex === lessonThreeLineIndex);
const lessonThreeOutput = translate(lessonThreeInput);
const lessonThreeBar = lessonThreeLineEvents.find((event) => event.type === "bar");
const lessonThreeFirstNote = lessonThreeLineEvents.find((event) => event.type === "note");
const lessonThreeBarX = lessonThreeBar
  ? lessonThreeOutput.match(new RegExp(`<use\\b(?=[^>]*notepos="${lessonThreeBar.notepos}")[^>]*>`))?.[0].match(/\bx="([^"]+)"/)?.[1]
  : null;
const lessonThreeFirstNoteX = lessonThreeFirstNote
  ? lessonThreeOutput.match(new RegExp(`<use\\b(?=[^>]*notepos="${lessonThreeFirstNote.notepos}")[^>]*>`))?.[0].match(/\bx="([^"]+)"/)?.[1]
  : null;
if (
  !lessonThreeBarX
  || !lessonThreeFirstNoteX
  || Number(lessonThreeFirstNoteX) - Number(lessonThreeBarX) < 20
) {
  failures.push(`03-第三课C大调a小调.jps: leading bar overlaps the first note on the selected line (bar=${lessonThreeBarX ?? "<missing>"}, note=${lessonThreeFirstNoteX ?? "<missing>"})`);
}

const lessonFourteenInput = await readFile(path.join(
  workspaceRoot,
  "public",
  "何家义从零起步学口琴",
  "14-第十四课连音与断音.jps",
), "utf8");
const lessonFourteenEvents = parseJpsEvents(lessonFourteenInput);
const lessonFourteenOutput = translate(lessonFourteenInput);
const lessonFourteenInvariantError = checkNotationLayoutInvariants(lessonFourteenOutput, "14-第十四课连音与断音.jps");
const lessonFourteenUseCount = [...lessonFourteenOutput.matchAll(/<use\b[^>]*notepos="[^"]+"[^>]*>/g)].length;
const extendedOrnamentInput = [
  "V: 1.0",
  "B: Extended Sustained Ornament",
  "D: C",
  "P: 4/4",
  "Q: | 7,&cy+ - - |",
].join("\n");
const extendedOrnamentEvents = parseJpsEvents(extendedOrnamentInput);
const extendedOrnamentOutput = translate(extendedOrnamentInput);
if (
  lessonFourteenEvents.filter((event) => event.sustainedOrnament === "cy+").length !== 2
  || (lessonFourteenOutput.match(/xlink:href="#changyinfu2"/g) ?? []).length !== 2
  || extendedOrnamentEvents.filter((event) => event.sustainedOrnament === "cy+").length !== 1
  || (extendedOrnamentOutput.match(/xlink:href="#changyinfu2"/g) ?? []).length !== 1
  || !extendedOrnamentOutput.includes('<g id="changyinfu1"')
) {
  failures.push("14-第十四课连音与断音.jps: extended sustained ornaments were not parsed and rendered");
}
if (lessonFourteenInvariantError || lessonFourteenUseCount !== lessonFourteenEvents.length) {
  failures.push(lessonFourteenInvariantError ?? `14-第十四课连音与断音.jps: expected ${lessonFourteenEvents.length} rendered events, got ${lessonFourteenUseCount}`);
}

const titleIndependenceFixtures = [
  ["何家义从零起步学口琴", "04-第四课演奏升降半音.jps"],
  ["何家义从零起步学口琴", "07-第七课F大调d小调.jps"],
  ["何家义从零起步学口琴", "09-第九课D大调b小调.jps"],
  ["何家义从零起步学口琴", "14-第十四课连音与断音.jps"],
  ["何家义从零起步学口琴", "15-第十五课降E大调c小调.jps"],
  ["songs", "土耳其进行曲.jps"],
  ["songs", "土耳其进行曲-A.jps"],
];
for (const [dir, fileName] of titleIndependenceFixtures) {
  const originalInput = await readFile(path.join(workspaceRoot, "public", dir, fileName), "utf8");
  const originalTitle = parseJps(originalInput).headerValues.B?.[0] ?? parseJps(originalInput).header.B ?? "";
  const sentinel = "__GENERIC_TITLE_CHECK__";
  const renamedInput = originalInput.replace(/^(B:\s*).*$/m, `$1${sentinel}`);
  const originalSvg = normalizeSvgForParity(translate(originalInput));
  const renamedSvg = normalizeSvgForParity(translate(renamedInput)).replaceAll(sentinel, originalTitle);
  if (originalSvg !== renamedSvg) {
    failures.push(`${fileName}: rendered layout changed when B: title was renamed`);
  }
}

const bookIndexFixtures = [
  { dir: "Chromatic-Harmonica-Solos", title: "Chromatic Harmonica Solos", expectedPages: 2 },
  { dir: "Chromatic-Harmonica-Songbook", title: "Chromatic Harmonica Songbook", expectedPages: 1 },
  { dir: "何家义-Virtuoso Harmonica Solos", title: "Virtuoso Harmonica Solos", expectedPages: 1 },
];
for (const { dir, title, expectedPages } of bookIndexFixtures) {
  const indexInput = await readFile(path.join(workspaceRoot, "public", dir, "index.jps"), "utf8");
  const indexParsed = parseJps(indexInput);
  const indexNoteLines = indexParsed.lines.filter((line) => line.type === "N");
  const indexPages = translateToSvgPages(indexInput);
  if (
    indexNoteLines.length === 0
    || parseJpsEvents(indexInput).some((event) => event.type === "note")
    || indexPages.length !== expectedPages
    || !indexPages.every((page) => page.includes(title) && page.includes('xml:space="preserve"'))
    || !indexNoteLines.every((line) => {
      const escaped = line.content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return indexPages.some((page) => page.includes(escaped));
    })
  ) {
    failures.push(`${dir}/index.jps: N: book index lines or [fenye] page count (${indexPages.length}/${expectedPages}) failed to render`);
  }
}

if (sourceName === "songs") {
  const customBeatInput = await readPublicFixture("abc-examples.jps", ["songs", "abc-spec"]);
  const customBeatEvents = parseJpsEvents(customBeatInput).filter((event) => event.type === "note");
  const joinIndexes = customBeatEvents
    .map((event, index) => event.beatJoinAfter ? index : -1)
    .filter((index) => index >= 0);
  const splitIndexes = customBeatEvents
    .map((event, index) => event.beatSplitAfter ? index : -1)
    .filter((index) => index >= 0);
  if (joinIndexes.join(",") !== "1,3,4" || splitIndexes.join(",") !== "6") {
    failures.push("abc-examples custom beat markers were not parsed on the expected notes");
  }

  const customBeatOutput = translate(customBeatInput);
  const beamLines = [...customBeatOutput.matchAll(/<line x1="([^"]+)"[^>]*x2="([^"]+)"[^>]*data-type="jianshixian"/g)]
    .map((match) => ({ x1: Number(match[1]), x2: Number(match[2]) }));
  if (
    beamLines.length !== 8
    || beamLines[0].x1 !== 112
    || beamLines[0].x2 !== 174
    || beamLines[1].x1 !== 199.5
    || beamLines[1].x2 !== 261.5
    || beamLines[7].x1 !== 539.5
    || beamLines[7].x2 !== 576.5
  ) {
    failures.push("abc-examples join markers did not produce the expected three-note primary beams");
  }
  if (beamLines[2].x2 - beamLines[2].x1 !== 12 || beamLines[3].x2 - beamLines[3].x1 !== 12) {
    failures.push("abc-examples split marker did not isolate the opening sixteenth beams");
  }
}

console.log(`Checked ${jpsFiles.length} ${sourceName} JPS files: ${parityMatches} parity matches, ${genericLayoutMatches} generic-layout verified, ${jpsFiles.length - parityMatches - genericLayoutMatches - missingCaches - staleCaches} mismatched, ${staleCaches} stale caches skipped, ${missingCaches} missing caches skipped`);

if (failures.length > 0) {
  throw new Error(`${sourceName} JPS verification failed:\n- ${failures.join("\n- ")}`);
}

console.log(`Verified ${jpsFiles.length} ${sourceName} JPS files against cached parity${sourceName === "jps-files" ? " and live edit propagation" : ""}${sourceName === "songs" ? ", plus abc-examples custom beat behavior" : ""}`);
