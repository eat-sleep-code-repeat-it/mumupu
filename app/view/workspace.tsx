"use client";

import Link from "next/link";
import {
  type ChangeEvent as ReactChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { checkScriptRules, type ScriptRuleIssue } from "@/lib/accidental-rules";

type JpsFile = {
  name: string;
  path: string;
  lastModified: number;
};

type SaveFileHandle = {
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
};

type SaveFilePicker = (options: {
  suggestedName: string;
  types: Array<{
    description: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<SaveFileHandle>;

type JpsFolder = {
  name: string;
  path: string;
  files: JpsFile[];
  folders: JpsFolder[];
};

const DEFAULT_CREATE_SCRIPT = `#============================以下为描述头定义==========================
V: 1.0
B:
D: C
P: 4/4
#============================以下开始简谱主体==========================
Q: `;

const HELP_SECTIONS = [
  { id: "help", label: "Help" },
  { id: "hejiaye", label: "Hejiaye" },
  { id: "yasuo-watani", label: "和谷泰扶 Yasuo Watani" },
  { id: "nobuo-tokunaga", label: "徳永延生 Nobuo Tokunaga" },
  { id: "naoko-takeuchi-videos", label: "竹内直子 Naoko Takeuchi" },
  { id: "risa-minami", label: "南里沙 Risa Minami" },
  { id: "rei-yamashita", label: "山下伶 Rei Yamashita" },
] as const;

type HelpSectionId = (typeof HELP_SECTIONS)[number]["id"];

function filterFolders(folders: JpsFolder[], filter: string): JpsFolder[] {
  if (!filter) {
    return folders;
  }

  return folders.flatMap((folder) => {
    if (folder.name.toLocaleLowerCase().includes(filter)) {
      return [folder];
    }

    const files = folder.files.filter((file) =>
      file.name.toLocaleLowerCase().includes(filter),
    );
    const nestedFolders = filterFolders(folder.folders, filter);
    return files.length > 0 || nestedFolders.length > 0
      ? [{ ...folder, files, folders: nestedFolders }]
      : [];
  });
}

function countFiles(folders: JpsFolder[]): number {
  return folders.reduce(
    (count, folder) => count + folder.files.length + countFiles(folder.folders),
    0,
  );
}

function mostRecentlyUpdatedJpsFile(folders: JpsFolder[]): JpsFile | null {
  const files = folders.flatMap((folder) => [
    ...folder.files,
    ...listJpsFiles(folder.folders),
  ]);
  return files.sort(
    (left, right) =>
      right.lastModified - left.lastModified || left.path.localeCompare(right.path),
  )[0] ?? null;
}

function listJpsFiles(folders: JpsFolder[]): JpsFile[] {
  return folders.flatMap((folder) => [
    ...folder.files,
    ...listJpsFiles(folder.folders),
  ]);
}

function folderPathsForFile(filePath: string): string[] {
  const segments = filePath.split("/");
  segments.pop();
  return segments.map((_, index) => segments.slice(0, index + 1).join("/"));
}

function folderPaths(folders: JpsFolder[]): string[] {
  return folders.flatMap((folder) => [folder.path, ...folderPaths(folder.folders)]);
}

function publicFileUrl(filePath: string): string {
  return `/${filePath.split("/").map(encodeURIComponent).join("/")}`;
}

function isLocalHostname(hostname: string): boolean {
  const normalizedHostname = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  return normalizedHostname === "localhost" || normalizedHostname === "127.0.0.1" || normalizedHostname === "::1";
}

function subscribeToHostnameChanges(): () => void {
  return () => {};
}

function isLocalDevelopmentHost(): boolean {
  return process.env.NODE_ENV === "development" && isLocalHostname(window.location.hostname);
}

function scriptFilename(script: string): string {
  const title = script.match(/^B:\s*(.+)$/m)?.[1]?.trim() || "score";
  const safeTitle = title
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim();
  return `${safeTitle || "score"}.jps`;
}

function renderHighlightedScript(text: string, issues: ScriptRuleIssue[]): ReactNode {
  if (issues.length === 0) {
    return text;
  }

  const parts: ReactNode[] = [];
  let cursor = 0;

  issues.forEach((issue, index) => {
    if (issue.start > cursor) {
      parts.push(text.slice(cursor, issue.start));
    }
    parts.push(
      <mark
        key={`${issue.start}-${index}`}
        title={issue.message}
        className="rounded-sm bg-amber-300 text-black underline decoration-red-700 decoration-2 underline-offset-2"
      >
        {text.slice(issue.start, issue.end)}
      </mark>,
    );
    cursor = issue.end;
  });

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts;
}

function summarizeRuleIssues(issues: ScriptRuleIssue[]): string {
  const summaries = [
    ["accidental", "possible missing natural sign"],
    ["bracket", "bracket pairing issue"],
    ["quote", "unpaired double quote"],
  ].flatMap(([kind, label]) => {
    const count = issues.filter((issue) => issue.kind === kind).length;
    return count > 0 ? [`${count} ${label}${count === 1 ? "" : "s"}`] : [];
  });

  return `Found ${summaries.join(", ")}. Review the highlighted locations.`;
}

type FolderTreeProps = {
  folders: JpsFolder[];
  expandedFolders: Set<string>;
  selectedFile: string | null;
  onToggleFolder: (folderPath: string) => void;
  onSelectFile: (file: JpsFile) => void;
  depth?: number;
};

function FolderTree({
  folders,
  expandedFolders,
  selectedFile,
  onToggleFolder,
  onSelectFile,
  depth = 0,
}: FolderTreeProps) {
  return folders.map((folder) => {
    const isExpanded = expandedFolders.has(folder.path);
    return (
      <div key={folder.path}>
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => onToggleFolder(folder.path)}
          className="flex min-h-11 w-full items-center gap-2 py-2 pr-3 text-left text-sm font-medium text-gray-800 hover:bg-gray-200 md:min-h-0"
          style={{ paddingLeft: 12 + depth * 14 }}
        >
          <span aria-hidden="true" className="w-3 shrink-0 text-center text-gray-500">
            {isExpanded ? "-" : "+"}
          </span>
          <span className="min-w-0 truncate" title={folder.name}>{folder.name}</span>
        </button>
        {isExpanded && (
          <div>
            {folder.folders.length > 0 && (
              <FolderTree
                folders={folder.folders}
                expandedFolders={expandedFolders}
                selectedFile={selectedFile}
                onToggleFolder={onToggleFolder}
                onSelectFile={onSelectFile}
                depth={depth + 1}
              />
            )}
            {folder.files.map((file) => (
              <button
                key={file.path}
                type="button"
                title={file.name}
                onClick={() => onSelectFile(file)}
                className={`block min-h-11 w-full truncate py-2 pr-3 text-left text-sm md:min-h-0 ${
                  selectedFile === file.path
                    ? "bg-blue-100 font-medium text-blue-900"
                    : "text-gray-700 hover:bg-gray-200"
                }`}
                style={{ paddingLeft: 39 + depth * 14 }}
              >
                {file.name}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  });
}

export default function ScriptWorkspace({ createPage = false }: { createPage?: boolean }) {
  const [text, setText] = useState(createPage ? DEFAULT_CREATE_SCRIPT : "");
  const [svgs, setSvgs] = useState<string[]>([]);
  const [renderedText, setRenderedText] = useState<string | null>(null);
  const [folders, setFolders] = useState<JpsFolder[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [fileFilter, setFileFilter] = useState("");
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [lastExportedText, setLastExportedText] = useState(
    createPage ? DEFAULT_CREATE_SCRIPT : "",
  );
  const [fileError, setFileError] = useState("");
  const [renderError, setRenderError] = useState("");
  const [semitoneShift, setSemitoneShift] = useState("0");
  const [transposeError, setTransposeError] = useState("");
  const [transposeMessage, setTransposeMessage] = useState("");
  const [isSavingEdits, setIsSavingEdits] = useState(false);
  const [saveEditsError, setSaveEditsError] = useState("");
  const [saveEditsMessage, setSaveEditsMessage] = useState("");
  const [isSavingCreateScript, setIsSavingCreateScript] = useState(false);
  const [createSaveError, setCreateSaveError] = useState("");
  const [isExportingMusicXML, setIsExportingMusicXML] = useState(false);
  const [musicXMLExportError, setMusicXMLExportError] = useState("");
  const [isTransposing, setIsTransposing] = useState(false);
  const [isRenderingSelectedFile, setIsRenderingSelectedFile] = useState(false);
  const [renderRevision, setRenderRevision] = useState(0);
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isHelpDialogOpen, setIsHelpDialogOpen] = useState(false);
  const [activeHelpSection, setActiveHelpSection] = useState<HelpSectionId>("help");
  const [helpMenuWidth, setHelpMenuWidth] = useState(192);
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);
  const [createSplitWidth, setCreateSplitWidth] = useState<number | null>(null);
  const [createSplitHeight, setCreateSplitHeight] = useState<number | null>(null);
  const [createSplitMaxWidth, setCreateSplitMaxWidth] = useState(720);
  const [createSplitMaxHeight, setCreateSplitMaxHeight] = useState(720);
  const [createSplitDirection, setCreateSplitDirection] = useState<
    "horizontal" | "vertical"
  >("horizontal");
  const [createPreviewVisible, setCreatePreviewVisible] = useState(true);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const helpMenuRef = useRef<HTMLElement | null>(null);
  const createSplitContainerRef = useRef<HTMLDivElement | null>(null);
  const createPreviewPanelRef = useRef<HTMLElement | null>(null);
  const helpDialogRef = useRef<HTMLDialogElement | null>(null);
  const scriptEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const scriptHighlightRef = useRef<HTMLPreElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const helpMenuResizeCleanupRef = useRef<(() => void) | null>(null);
  const createSplitCleanupRef = useRef<(() => void) | null>(null);
  const fileRequestRef = useRef<AbortController | null>(null);
  const selectedFileRenderGenerationRef = useRef(0);
  const canSaveEdits = useSyncExternalStore(
    subscribeToHostnameChanges,
    isLocalDevelopmentHost,
    () => false,
  );
  const ruleCheckIssues = useMemo(() => checkScriptRules(text), [text]);
  const hasUnsavedEdits = selectedFile !== null && lastSavedText !== null && text !== lastSavedText;
  const hasUnexportedCreateScript = createPage && text !== lastExportedText;

  useEffect(() => {
    const dialog = helpDialogRef.current;
    if (!dialog) {
      return;
    }

    if (isHelpDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isHelpDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [isHelpDialogOpen]);

  useEffect(() => {
    if (!hasUnexportedCreateScript) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnexportedCreateScript]);

  function handleCreatePageNavigation(event: { preventDefault: () => void }) {
    if (
      hasUnexportedCreateScript
      && !window.confirm("Your script has changes that have not been saved or exported. Leave this page and discard them?")
    ) {
      event.preventDefault();
    }
  }

  async function renderScore(script: string, signal?: AbortSignal): Promise<{ pages: string[]; exportSvg: string }> {
    const response = await fetch("/api/jianpu", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
      body: script,
      signal,
    });

    if (!response.ok) {
      const data = await response.json() as { error?: unknown };
      throw new Error(
        typeof data.error === "string" ? data.error : `Renderer request failed: ${response.status}`,
      );
    }

    const data = await response.json() as { pages?: unknown; exportSvg?: unknown };
    if (!Array.isArray(data.pages) || data.pages.length === 0 || !data.pages.every((page) => typeof page === "string")) {
      throw new Error("Renderer returned an invalid page list");
    }
    if (typeof data.exportSvg !== "string") {
      throw new Error("Renderer returned an invalid SVG export");
    }
    return { pages: data.pages, exportSvg: data.exportSvg };
  }

  function getPreviewErrorMessage(error: unknown): string {
    const reason = error instanceof Error ? error.message : "Unknown rendering error.";
    return `Could not render preview: ${reason}`;
  }

  useEffect(() => {
    if (createPage) {
      return;
    }

    const controller = new AbortController();

    fetch("/api/songs", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Request failed: ${response.status}`);
        }
        return response.json() as Promise<{ folders: JpsFolder[] }>;
      })
      .then((data) => {
        setFolders(data.folders);
        const latestFile = mostRecentlyUpdatedJpsFile(data.folders);
        if (!latestFile) {
          throw new Error("No JPS files were found.");
        }
        setExpandedFolders(new Set(folderPathsForFile(latestFile.path)));
        void handleSelectFile(latestFile);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        console.error("Failed to load song list:", error);
        setFileError("Could not load songs.");
      });

    return () => {
      controller.abort();
      fileRequestRef.current?.abort();
    };
  }, [createPage]);

  useEffect(() => () => resizeCleanupRef.current?.(), []);
  useEffect(() => () => helpMenuResizeCleanupRef.current?.(), []);
  useEffect(() => () => createSplitCleanupRef.current?.(), []);

  useEffect(() => {
    const container = createSplitContainerRef.current;
    if (!container) {
      return;
    }

    const updateSplitBounds = () => {
      const maxWidth = Math.floor(
        Math.max(220, container.getBoundingClientRect().width - 224),
      );
      const maxHeight = Math.floor(
        Math.max(220, container.getBoundingClientRect().height - 224),
      );
      setCreateSplitMaxWidth(maxWidth);
      setCreateSplitMaxHeight(maxHeight);
      setCreateSplitWidth((width) =>
        width === null ? null : Math.min(maxWidth, Math.max(220, width)),
      );
      setCreateSplitHeight((height) =>
        height === null ? null : Math.min(maxHeight, Math.max(220, height)),
      );
    };
    const updateSplitDirection = () => {
      setCreateSplitDirection(
        window.innerWidth > window.innerHeight ? "horizontal" : "vertical",
      );
    };

    updateSplitBounds();
    updateSplitDirection();
    const observer = new ResizeObserver(updateSplitBounds);
    observer.observe(container);
    window.addEventListener("resize", updateSplitDirection);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateSplitDirection);
    };
  }, []);

  useEffect(() => {
    const editor = scriptEditorRef.current;
    const highlight = scriptHighlightRef.current;
    if (editor && highlight) {
      highlight.scrollTop = editor.scrollTop;
      highlight.scrollLeft = editor.scrollLeft;
    }
  }, [ruleCheckIssues]);

  useEffect(() => {
    if (!text) {
      return;
    }

    const renderGeneration = selectedFileRenderGenerationRef.current;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      renderScore(text, controller.signal)
        .then(({ pages }) => {
          setSvgs(pages);
          setRenderedText(text);
          setRenderError("");
          if (renderGeneration === selectedFileRenderGenerationRef.current) {
            setIsRenderingSelectedFile(false);
          }
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          console.error("Automatic score preview failed:", error);
          setRenderedText(null);
          setRenderError(getPreviewErrorMessage(error));
          if (renderGeneration === selectedFileRenderGenerationRef.current) {
            setIsRenderingSelectedFile(false);
          }
        });
    }, 400);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [text, renderRevision]);

  async function handleSave() {
    const title = text.match(/^B:\s*(.+)$/m)?.[1]?.trim() || "score";
    const filename = `${title.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")}.svg`;
    const showSaveFilePicker = (
      window as Window & { showSaveFilePicker?: SaveFilePicker }
    ).showSaveFilePicker;

    try {
      const fileHandle = showSaveFilePicker
        ? await showSaveFilePicker({
            suggestedName: filename,
            types: [
              {
                description: "SVG image",
                accept: { "image/svg+xml": [".svg"] },
              },
            ],
          })
        : null;
      const { pages, exportSvg } = await renderScore(text);
      setSvgs(pages);
      setRenderedText(text);
      const blob = new Blob([exportSvg], { type: "image/svg+xml;charset=utf-8" });

      if (fileHandle) {
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        setLastExportedText(text);
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      setLastExportedText(text);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      console.error("Save failed:", error);
    }
  }

  async function handleSaveCreateScript() {
    if (!text.trim() || isSavingCreateScript) {
      return;
    }

    setIsSavingCreateScript(true);
    setCreateSaveError("");

    try {
      const showSaveFilePicker = (
        window as Window & { showSaveFilePicker?: SaveFilePicker }
      ).showSaveFilePicker;
      const filename = scriptFilename(text);

      if (showSaveFilePicker) {
        const fileHandle = await showSaveFilePicker({
          suggestedName: filename,
          types: [
            {
              description: "JPS script",
              accept: { "text/plain": [".jps"] },
            },
          ],
        });
        const writable = await fileHandle.createWritable();
        await writable.write(new Blob([text], { type: "text/plain;charset=utf-8" }));
        await writable.close();
      } else {
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      setLastExportedText(text);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      console.error("Save JPS script failed:", error);
      setCreateSaveError(error instanceof Error ? error.message : "Could not save the JPS script.");
    } finally {
      setIsSavingCreateScript(false);
    }
  }

  async function handleExportMusicXML() {
    setIsExportingMusicXML(true);
    setMusicXMLExportError("");
    try {
      const response = await fetch("/api/jps-to-musicxml", {
        method: "POST",
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
        },
        body: text,
      });
      const data = await response.json() as {
        musicXml?: unknown;
        filename?: unknown;
        error?: unknown;
      };
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : `Request failed: ${response.status}`,
        );
      }
      if (typeof data.musicXml !== "string" || typeof data.filename !== "string") {
        throw new Error("MusicXML converter returned an invalid response.");
      }

      const blob = new Blob([data.musicXml], {
        type: "application/vnd.recordare.musicxml+xml;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = data.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setLastExportedText(text);
    } catch (error) {
      console.error("MusicXML export failed:", error);
      setMusicXMLExportError(
        error instanceof Error ? error.message : "Could not export the JPS script.",
      );
    } finally {
      setIsExportingMusicXML(false);
    }
  }

  async function handleTranspose() {
    const adjustment = Number(semitoneShift);
    if (!Number.isInteger(adjustment)) {
      setTransposeError("Please enter an integer transpose value, for example -1 or 1.");
      return;
    }

    const renderGeneration = selectedFileRenderGenerationRef.current;
    setIsTransposing(true);
    setTransposeError("");
    setTransposeMessage("");
    setSaveEditsError("");
    setSaveEditsMessage("");

    try {
      const response = await fetch("/api/transpose", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ script: text, adjustment }),
      });

      const data = await response.json() as { script?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : `Request failed: ${response.status}`,
        );
      }
      if (typeof data.script !== "string") {
        throw new Error("Transpose returned an invalid script.");
      }
      if (renderGeneration !== selectedFileRenderGenerationRef.current) {
        return;
      }

      setText(data.script);
      setTransposeMessage(`Transposed script by ${adjustment} semitone${Math.abs(adjustment) === 1 ? "" : "s"}.`);
    } catch (error) {
      if (renderGeneration !== selectedFileRenderGenerationRef.current) {
        return;
      }
      console.error("Transpose failed:", error);
      setTransposeError(
        error instanceof Error ? error.message : "Transpose failed. Please try again.",
      );
    } finally {
      setIsTransposing(false);
    }
  }

  async function handleSelectFile(file: JpsFile) {
    fileRequestRef.current?.abort();
    const controller = new AbortController();
    fileRequestRef.current = controller;
    selectedFileRenderGenerationRef.current += 1;
    setFileError("");
    setRenderError("");
    setTransposeMessage("");
    setTransposeError("");
    setSaveEditsError("");
    setSaveEditsMessage("");
    setIsRenderingSelectedFile(true);
    try {
      const response = await fetch(publicFileUrl(file.path), {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
      }

      const content = await response.text();
      setText(content);
      setLastSavedText(content);
      setSemitoneShift("0");
      setRenderRevision((current) => current + 1);
      setSelectedFile(file.path);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      console.error("Failed to load song:", error);
      setFileError(`Could not load ${file.name}.`);
      if (fileRequestRef.current === controller) {
        setIsRenderingSelectedFile(false);
      }
    }
  }

  async function handleImportFileChange(
    event: ReactChangeEvent<HTMLInputElement>,
  ) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    const fileName = file.name.toLowerCase();
    const isMusicXml = /\.(musicxml|xml|mxl)$/.test(fileName);
    if (!isMusicXml && !/\.(jps|txt)$/.test(fileName)) {
      setFileError("Choose a .jps, .txt, .musicxml, .xml, or .mxl file.");
      return;
    }
    if (
      (hasUnsavedEdits || hasUnexportedCreateScript)
      && !window.confirm("Discard your unsaved script and import another?")
    ) {
      return;
    }

    fileRequestRef.current?.abort();
    fileRequestRef.current = null;
    selectedFileRenderGenerationRef.current += 1;
    const renderGeneration = selectedFileRenderGenerationRef.current;
    setFileError("");
    setRenderError("");
    setTransposeError("");
    setTransposeMessage("");
    setSaveEditsError("");
    setSaveEditsMessage("");
    setCreateSaveError("");
    setIsRenderingSelectedFile(false);

    try {
      let content: string;
      if (isMusicXml) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetch("/api/musicxml-to-jps", {
          method: "POST",
          body: formData,
        });
        const data = await response.json() as { script?: unknown; error?: unknown };
        if (!response.ok) {
          throw new Error(
            typeof data.error === "string" ? data.error : `Request failed: ${response.status}`,
          );
        }
        if (typeof data.script !== "string") {
          throw new Error("MusicXML converter returned an invalid script.");
        }
        content = data.script;
      } else {
        content = await file.text();
      }
      if (renderGeneration !== selectedFileRenderGenerationRef.current) {
        return;
      }
      setSelectedFile(null);
      setLastSavedText(null);
      setText(content);
      setSemitoneShift("0");
      setRenderRevision((current) => current + 1);
    } catch (error) {
      if (renderGeneration !== selectedFileRenderGenerationRef.current) {
        return;
      }
      console.error("Failed to import script:", error);
      setFileError(error instanceof Error ? error.message : `Could not import ${file.name}.`);
    }
  }

  async function handleSaveEdits() {
    if (!selectedFile || !canSaveEdits) {
      setSaveEditsError("Select a song file and open the viewer locally to save edits.");
      return;
    }
    if (!hasUnsavedEdits || isRenderingSelectedFile || isSavingEdits) {
      return;
    }

    if (!window.confirm(`Save edits to ${selectedFile}? This will overwrite the existing file.`)) {
      return;
    }

    const filePath = selectedFile;
    const renderGeneration = selectedFileRenderGenerationRef.current;
    setIsSavingEdits(true);
    setSaveEditsError("");
    setSaveEditsMessage("");

    try {
      const response = await fetch("/api/songs/save", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ path: filePath, content: text }),
      });

      const data = await response.json() as { saved?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : `Request failed: ${response.status}`,
        );
      }
      if (data.saved !== true) {
        throw new Error("Save endpoint returned an invalid response.");
      }
      if (renderGeneration !== selectedFileRenderGenerationRef.current) {
        return;
      }

      setLastSavedText(text);
      setSaveEditsMessage(`Saved edits to ${filePath}.`);
    } catch (error) {
      if (renderGeneration !== selectedFileRenderGenerationRef.current) {
        return;
      }
      console.error("Save edits failed:", error);
      setSaveEditsError(error instanceof Error ? error.message : "Could not save edits.");
    } finally {
      setIsSavingEdits(false);
    }
  }

  function handleScriptEditorScroll() {
    const editor = scriptEditorRef.current;
    const highlight = scriptHighlightRef.current;
    if (editor && highlight) {
      highlight.scrollTop = editor.scrollTop;
      highlight.scrollLeft = editor.scrollLeft;
    }
  }

  function handleToggleFolder(folderPath: string) {
    setExpandedFolders((current) => {
      const next = new Set(current);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  }

  function handleFileFilterChange(value: string) {
    setFileFilter(value);
    if (value.trim()) {
      setExpandedFolders((current) => new Set([...current, ...folderPaths(folders)]));
    }
  }

  function clampSidebarWidth(width: number) {
    const maximumWidth = Math.max(160, Math.min(480, window.innerWidth - 320));
    return Math.min(maximumWidth, Math.max(160, width));
  }

  function clampHelpMenuWidth(width: number) {
    return Math.min(400, Math.max(160, width));
  }

  function handleHelpMenuResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    helpMenuResizeCleanupRef.current?.();
    event.currentTarget.setPointerCapture(event.pointerId);

    const startX = event.clientX;
    const startWidth = helpMenuRef.current?.getBoundingClientRect().width ?? helpMenuWidth;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (moveEvent: PointerEvent) => {
      setHelpMenuWidth(
        clampHelpMenuWidth(startWidth + moveEvent.clientX - startX),
      );
    };
    const stopResizing = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
      window.removeEventListener("pointercancel", stopResizing);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      helpMenuResizeCleanupRef.current = null;
    };

    helpMenuResizeCleanupRef.current = stopResizing;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    window.addEventListener("pointercancel", stopResizing);
  }

  function handleHelpMenuResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const currentWidth =
      helpMenuRef.current?.getBoundingClientRect().width ?? helpMenuWidth;
    let nextWidth: number | null = null;

    if (event.key === "ArrowLeft") nextWidth = currentWidth - 16;
    if (event.key === "ArrowRight") nextWidth = currentWidth + 16;
    if (event.key === "Home") nextWidth = 160;
    if (event.key === "End") nextWidth = 400;

    if (nextWidth !== null) {
      event.preventDefault();
      setHelpMenuWidth(clampHelpMenuWidth(nextWidth));
    }
  }

  function clampCreateSplitWidth(width: number) {
    const containerWidth =
      createSplitContainerRef.current?.getBoundingClientRect().width ?? 664;
    const maximumWidth = Math.floor(Math.max(220, containerWidth - 224));
    return Math.min(maximumWidth, Math.max(220, width));
  }

  function handleCreateSplitResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    createSplitCleanupRef.current?.();

    const isHorizontal = createSplitDirection === "horizontal";
    const startPosition = isHorizontal ? event.clientX : event.clientY;
    const container = createSplitContainerRef.current?.getBoundingClientRect();
    const panel = createPreviewPanelRef.current?.getBoundingClientRect();
    const startSize = isHorizontal
      ? panel?.width ?? ((container?.width ?? 664) - 4) / 2
      : panel?.height ?? ((container?.height ?? 600) - 4) / 2;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    document.body.style.cursor = isHorizontal ? "col-resize" : "row-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const nextSize = startSize
        + (isHorizontal
          ? moveEvent.clientX - startPosition
          : moveEvent.clientY - startPosition);
      if (isHorizontal) {
        setCreateSplitWidth(clampCreateSplitWidth(nextSize));
      } else {
        const containerHeight =
          createSplitContainerRef.current?.getBoundingClientRect().height ?? 600;
        const maximumHeight = Math.floor(Math.max(220, containerHeight - 224));
        setCreateSplitHeight(Math.min(maximumHeight, Math.max(220, nextSize)));
      }
    };
    const stopResizing = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
      window.removeEventListener("pointercancel", stopResizing);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      createSplitCleanupRef.current = null;
    };

    createSplitCleanupRef.current = stopResizing;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    window.addEventListener("pointercancel", stopResizing);
  }

  function handleCreateSplitResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const isHorizontal = createSplitDirection === "horizontal";
    const container = createSplitContainerRef.current?.getBoundingClientRect();
    const panel = createPreviewPanelRef.current?.getBoundingClientRect();
    const currentSize = isHorizontal
      ? panel?.width ?? ((container?.width ?? 664) - 4) / 2
      : panel?.height ?? ((container?.height ?? 600) - 4) / 2;
    let nextSize: number | null = null;

    if (isHorizontal && event.key === "ArrowLeft") nextSize = currentSize - 16;
    if (isHorizontal && event.key === "ArrowRight") nextSize = currentSize + 16;
    if (!isHorizontal && event.key === "ArrowUp") nextSize = currentSize - 16;
    if (!isHorizontal && event.key === "ArrowDown") nextSize = currentSize + 16;
    if (event.key === "Home") nextSize = 220;
    if (event.key === "End") {
      nextSize = isHorizontal ? createSplitMaxWidth : createSplitMaxHeight;
    }

    if (nextSize !== null) {
      event.preventDefault();
      if (isHorizontal) {
        setCreateSplitWidth(clampCreateSplitWidth(nextSize));
      } else {
        setCreateSplitHeight(
          Math.min(createSplitMaxHeight, Math.max(220, nextSize)),
        );
      }
    }
  }

  function adjustSemitoneShift(amount: number) {
    const current = semitoneShift.trim() === "" ? 0 : Number(semitoneShift);
    const next = Number.isInteger(current) ? current + amount : amount;
    setSemitoneShift(String(next));
    setTransposeError("");
  }

  function handleResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    resizeCleanupRef.current?.();

    const startX = event.clientX;
    const startWidth = sidebarRef.current?.getBoundingClientRect().width ?? 256;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (moveEvent: PointerEvent) => {
      setSidebarWidth(clampSidebarWidth(startWidth + moveEvent.clientX - startX));
    };
    const stopResizing = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
      window.removeEventListener("pointercancel", stopResizing);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = stopResizing;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    window.addEventListener("pointercancel", stopResizing);
  }

  function handleResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const currentWidth = sidebarRef.current?.getBoundingClientRect().width ?? 256;
    let nextWidth: number | null = null;

    if (event.key === "ArrowLeft") nextWidth = currentWidth - 16;
    if (event.key === "ArrowRight") nextWidth = currentWidth + 16;
    if (event.key === "Home") nextWidth = 160;
    if (event.key === "End") nextWidth = 480;

    if (nextWidth !== null) {
      event.preventDefault();
      setSidebarWidth(clampSidebarWidth(nextWidth));
    }
  }

  const buttonClass = (active: boolean) =>
    `min-h-11 rounded px-3 py-2 md:min-h-0 md:py-1 ${
      active
        ? "bg-blue-600 text-white"
        : "bg-gray-200 text-black hover:bg-gray-300"
    }`;
  const normalizedFilter = fileFilter.trim().toLocaleLowerCase();
  const visibleFolders = filterFolders(folders, normalizedFilter);
  const visibleFileCount = countFiles(visibleFolders);
  const canDownloadSvg =
    text.trim().length > 0 && renderedText === text && !isRenderingSelectedFile;
  const isValidSemitoneShift =
    semitoneShift.trim() !== "" && Number.isInteger(Number(semitoneShift));
  const previewContent = (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="min-h-0 flex-1">
        {isRenderingSelectedFile ? (
          <div
            className="flex h-full w-full items-center justify-center bg-white"
            role="status"
            aria-live="polite"
          >
            <span
              className="size-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600"
              aria-hidden="true"
            />
            <span className="sr-only">Rendering score...</span>
          </div>
        ) : renderError ? (
          <div className="p-4 text-red-700" role="alert">
            {renderError}
          </div>
        ) : (
          <div className="h-full w-full overflow-auto bg-gray-100 p-2 sm:p-4">
            <div className="mx-auto max-w-[1000px]">
              {svgs.map((page, index) => (
                <div
                  key={index}
                  aria-label={`Score page ${index + 1}`}
                  className="mb-4 bg-white shadow [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: page }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
  const scriptContent = (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div>
        {selectedFile && (
          <p className="text-sm text-gray-600">Editing {selectedFile}</p>
        )}
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded border border-gray-700 bg-black focus-within:border-blue-500">
        <pre
          ref={scriptHighlightRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-4 pb-16 font-mono text-base leading-6 text-white"
        >
          {renderHighlightedScript(text, ruleCheckIssues ?? [])}
        </pre>
        <textarea
          ref={scriptEditorRef}
          value={text}
          disabled={isTransposing || isSavingEdits}
          onChange={(event) => {
            setText(event.target.value);
            setCreateSaveError("");
            setMusicXMLExportError("");
            setTransposeMessage("");
            setTransposeError("");
            setSaveEditsError("");
            setSaveEditsMessage("");
          }}
          onScroll={handleScriptEditorScroll}
          wrap="off"
          aria-label="JPS script"
          className="absolute inset-0 h-full w-full resize-none overflow-auto rounded bg-transparent p-4 font-mono text-base leading-6 text-transparent caret-white outline-none placeholder:text-gray-500 selection:bg-blue-500/50 focus:border-blue-500"
        />
      </div>
    </div>
  );

  return (
    <main className="flex h-dvh flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]">
      <div className="relative flex min-h-0 flex-1">
        {!createPage && (isSidebarVisible || isMobileSidebarOpen) && (
          <>
            {isMobileSidebarOpen && (
              <button
                type="button"
                aria-label="Close file list"
                onClick={() => setIsMobileSidebarOpen(false)}
                className="fixed inset-0 z-40 bg-black/40 md:hidden"
              />
            )}
            <aside
              id="viewer-file-panel"
              ref={sidebarRef}
              aria-label="JPS files"
              className={`flex w-[min(85vw,20rem)] max-w-[85vw] shrink-0 flex-col bg-gray-50 md:static md:max-w-none md:shadow-none ${
                isMobileSidebarOpen
                  ? "fixed inset-y-0 left-0 z-50 shadow-xl md:z-auto"
                  : "hidden md:flex"
              } ${isSidebarVisible ? "md:flex" : "md:hidden"} md:w-44 lg:w-64`}
              style={sidebarWidth === null ? undefined : { width: sidebarWidth }}
            >
              <div className="border-b border-gray-300 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-gray-900">JPS files</h2>
                  <span className="text-xs text-gray-500">{visibleFileCount}</span>
                  <button
                    type="button"
                    onClick={() => setIsMobileSidebarOpen(false)}
                    className="min-h-11 rounded px-3 py-2 text-sm text-gray-900 hover:bg-gray-200 md:hidden"
                  >
                    Close
                  </button>
                </div>
                <input
                  type="search"
                  value={fileFilter}
                  onChange={(event) => handleFileFilterChange(event.target.value)}
                  placeholder="Filter files"
                  aria-label="Filter song files"
                  className="min-h-11 w-full border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-blue-600"
                />
                {fileError && (
                  <p className="mt-2 text-xs text-red-700" role="alert">{fileError}</p>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto py-1">
                <FolderTree
                  folders={visibleFolders}
                  expandedFolders={expandedFolders}
                  selectedFile={selectedFile}
                  onToggleFolder={handleToggleFolder}
                  onSelectFile={(file) => {
                    setIsMobileSidebarOpen(false);
                    void handleSelectFile(file);
                  }}
                />
              </div>
            </aside>

            {isSidebarVisible && (
              <div
                role="separator"
                aria-label="Resize file list"
                aria-orientation="vertical"
                aria-valuemin={160}
                aria-valuemax={480}
                aria-valuenow={sidebarWidth ?? undefined}
                tabIndex={0}
                onPointerDown={handleResizeStart}
                onKeyDown={handleResizeKeyDown}
                className="hidden w-1 shrink-0 cursor-col-resize touch-none border-x border-gray-300 bg-gray-100 outline-none hover:bg-blue-400 focus:bg-blue-500 md:block"
              />
            )}
          </>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col p-2 sm:p-3 md:p-4">
          <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Link
                href={createPage ? "/" : "/create"}
                onNavigate={handleCreatePageNavigation}
                className={`${buttonClass(false)} whitespace-nowrap`}
              >
                {createPage ? "Home" : "Create"}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setActiveHelpSection("help");
                  setIsHelpDialogOpen(true);
                }}
                className={`${buttonClass(false)} whitespace-nowrap`}
              >
                Help
              </button>
              {createPage && (
                <>
                  <input
                    ref={importFileRef}
                    type="file"
                    accept=".jps,.txt,.musicxml,.xml,.mxl"
                    onChange={(event) => void handleImportFileChange(event)}
                    className="hidden"
                    aria-label="Open script or MusicXML file"
                  />
                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    className={`${buttonClass(false)} whitespace-nowrap`}
                  >
                    Open
                  </button>
                </>
              )}
              {!createPage && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsMobileSidebarOpen(true)}
                    aria-expanded={isMobileSidebarOpen}
                    aria-controls="viewer-file-panel"
                    className={`${buttonClass(isMobileSidebarOpen)} whitespace-nowrap md:hidden`}
                  >
                    Files
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSidebarVisible((visible) => !visible)}
                    aria-expanded={isSidebarVisible}
                    aria-controls="viewer-file-panel"
                    className={`${buttonClass(isSidebarVisible)} hidden whitespace-nowrap md:inline-flex`}
                  >
                    Files
                  </button>
                </>
              )}
              {!createPage && (
                <button
                  type="button"
                  onClick={() => void handleExportMusicXML()}
                  disabled={text.trim().length === 0 || isExportingMusicXML}
                  className={`${buttonClass(false)} hidden whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {isExportingMusicXML ? "Exporting..." : "Export MusicXML"}
                </button>
              )}
              <div className={createPage ? "flex flex-wrap gap-2" : "contents"}>
                  <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-gray-700">
                    <span>Semitone shift</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Decrease semitone shift"
                        onClick={() => adjustSemitoneShift(-1)}
                        disabled={isTransposing || isSavingEdits}
                        className="touch-stepper-controls min-h-11 min-w-11 items-center justify-center rounded border border-gray-300 bg-white px-2 text-lg text-gray-900 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60 md:h-8 md:w-8 md:min-h-0 md:min-w-0 md:px-1 md:py-0 md:text-base"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        step="1"
                        value={semitoneShift}
                        aria-label="Semitone shift"
                        onChange={(event) => {
                          setSemitoneShift(event.target.value);
                          setTransposeError("");
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && isValidSemitoneShift && !isTransposing) {
                            void handleTranspose();
                          }
                        }}
                        className="min-h-11 w-12 rounded border border-gray-300 px-1 py-1 text-center md:min-h-0 md:w-14"
                      />
                      <button
                        type="button"
                        aria-label="Increase semitone shift"
                        onClick={() => adjustSemitoneShift(1)}
                        disabled={isTransposing || isSavingEdits}
                        className="touch-stepper-controls min-h-11 min-w-11 items-center justify-center rounded border border-gray-300 bg-white px-2 text-lg text-gray-900 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60 md:h-8 md:w-8 md:min-h-0 md:min-w-0 md:px-1 md:py-0 md:text-base"
                      >
                        +
                      </button>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleTranspose()}
                    disabled={!isValidSemitoneShift || isTransposing || isSavingEdits}
                    className="min-h-11 shrink-0 whitespace-nowrap rounded bg-gray-200 px-3 py-2 text-black hover:bg-gray-300 disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0 md:py-1">
                    {isTransposing ? "Transposing..." : "Transpose"}
                  </button>
                  {createPage && (
                    <button
                      type="button"
                      onClick={() => void handleSaveCreateScript()}
                      disabled={!text.trim() || isSavingCreateScript}
                      className="min-h-11 shrink-0 whitespace-nowrap rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0 md:py-1">
                      {isSavingCreateScript ? "Saving..." : "Save"}
                    </button>
                  )}
                  {!createPage && canSaveEdits && (
                    <button
                      type="button"
                      onClick={() => void handleSaveEdits()}
                      disabled={!selectedFile || !hasUnsavedEdits || isRenderingSelectedFile || isSavingEdits}
                      className="min-h-11 shrink-0 whitespace-nowrap rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0 md:py-1">
                      {isSavingEdits ? "Saving..." : "Save edits"}
                    </button>
                  )}
              </div>
            </div>
          </div>
          {createPage && fileError && (
            <p className="mb-2 text-sm text-red-700" role="alert">{fileError}</p>
          )}
          {createPage && createSaveError && (
            <p className="mb-2 text-sm text-red-700" role="alert">{createSaveError}</p>
          )}
          {musicXMLExportError && (
            <p className="mb-2 text-sm text-red-700" role="alert">{musicXMLExportError}</p>
          )}
          {transposeError && (
            <p className="mb-2 text-sm text-red-700" role="alert">{transposeError}</p>
          )}
          {transposeMessage && (
            <p className="mb-2 text-sm text-green-700" role="status">{transposeMessage}</p>
          )}
          {saveEditsError && (
            <p className="mb-2 text-sm text-red-700" role="alert">{saveEditsError}</p>
          )}
          {saveEditsMessage && (
            <p className="mb-2 text-sm text-green-700" role="status">{saveEditsMessage}</p>
          )}
          <div
              ref={createSplitContainerRef}
              className={`grid min-h-0 flex-1 ${
                !createPreviewVisible
                  ? "grid-cols-1 grid-rows-[minmax(0,1fr)]"
                  : createSplitDirection === "horizontal"
                    ? "grid-cols-[minmax(0,1fr)_4px_minmax(0,1fr)]"
                    : "grid-cols-1 grid-rows-[minmax(0,1fr)_4px_minmax(0,1fr)]"
              }`}
              style={
                !createPreviewVisible
                  ? undefined
                  : createSplitDirection === "horizontal"
                    ? createSplitWidth === null
                      ? undefined
                      : {
                          gridTemplateColumns: `minmax(0, ${createSplitWidth}px) 4px minmax(0, 1fr)`,
                        }
                    : createSplitHeight === null
                      ? undefined
                      : {
                          gridTemplateRows: `minmax(0, ${createSplitHeight}px) 4px minmax(0, 1fr)`,
                        }
              }
            >
              <section
                ref={createPreviewPanelRef}
                className={`${createPreviewVisible ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded border border-gray-300`}
              >
                <div className="flex items-center justify-end border-b border-gray-300 p-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={!canDownloadSvg}
                    className="min-h-11 shrink-0 whitespace-nowrap rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0 md:py-1"
                  >
                    Download SVG
                  </button>
                </div>
                {previewContent}
              </section>
              <div
                role="separator"
                aria-label="Resize preview and script panels"
                aria-orientation={
                  createSplitDirection === "horizontal" ? "vertical" : "horizontal"
                }
                aria-valuemin={220}
                aria-valuemax={
                  createSplitDirection === "horizontal"
                    ? createSplitMaxWidth
                    : createSplitMaxHeight
                }
                aria-valuenow={
                  createSplitDirection === "horizontal"
                    ? createSplitWidth === null
                      ? undefined
                      : Math.round(createSplitWidth)
                    : createSplitHeight === null
                      ? undefined
                      : Math.round(createSplitHeight)
                }
                tabIndex={0}
                onPointerDown={handleCreateSplitResizeStart}
                onKeyDown={handleCreateSplitResizeKeyDown}
                className={`touch-none border-gray-300 bg-gray-100 outline-none hover:bg-blue-400 focus:bg-blue-500 ${
                  createPreviewVisible
                    ? createSplitDirection === "horizontal"
                      ? "block h-full w-1 cursor-col-resize border-x"
                      : "block h-1 w-full cursor-row-resize border-y"
                    : "hidden"
                }`}
              />
              <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded border border-gray-300">
                <div className="flex items-center justify-between gap-2 border-b border-gray-300 p-2">
                  {text && (
                    <p
                      className="min-w-0 flex-1 truncate text-sm text-amber-800"
                      role="status"
                      title={
                        ruleCheckIssues.length === 0
                          ? "No rule issues found."
                          : summarizeRuleIssues(ruleCheckIssues)
                      }
                    >
                      {ruleCheckIssues.length === 0
                        ? "No rule issues found."
                        : summarizeRuleIssues(ruleCheckIssues)}
                    </p>
                  )}
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      aria-label="Preview panel visibility"
                      aria-pressed={createPreviewVisible}
                      onClick={() => setCreatePreviewVisible((visible) => !visible)}
                      className={buttonClass(createPreviewVisible)}
                    >
                      {createPreviewVisible ? "Hide preview" : "Show preview"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCreateSplitDirection((direction) =>
                          direction === "horizontal" ? "vertical" : "horizontal",
                        )
                      }
                      className={buttonClass(false)}
                    >
                      {createSplitDirection === "horizontal"
                        ? "Vertical split"
                        : "Horizontal split"}
                    </button>
                  </div>
                </div>
                {scriptContent}
              </section>
            </div>
          </div>
        <dialog
          ref={helpDialogRef}
          aria-label="Help"
          onClose={() => setIsHelpDialogOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              event.currentTarget.close();
            }
          }}
          className="inset-0 m-0 h-screen w-screen max-h-screen max-w-none overflow-hidden border-0 p-0 shadow-xl backdrop:bg-black/50"
        >
          <div className="flex h-full flex-col bg-white">
            <div className="flex justify-end border-b border-gray-200 p-2">
              <button
                type="button"
                onClick={() => setIsHelpDialogOpen(false)}
                className={`${buttonClass(false)} whitespace-nowrap`}
              >
                Close
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
              <nav
                ref={helpMenuRef}
                aria-label="Help sections"
                className="flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 p-2 sm:w-[var(--help-menu-width)] sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r"
                style={{ "--help-menu-width": `${helpMenuWidth}px` } as CSSProperties}
              >
                {HELP_SECTIONS.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    aria-current={activeHelpSection === section.id ? "page" : undefined}
                    onClick={() => setActiveHelpSection(section.id)}
                    className={`min-h-11 shrink-0 rounded px-3 py-2 text-left text-sm ${
                      activeHelpSection === section.id
                        ? "bg-blue-100 font-medium text-blue-900"
                        : "text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {section.label}
                  </button>
                ))}
              </nav>
              <div
                role="separator"
                aria-label="Resize help menu"
                aria-orientation="vertical"
                aria-valuemin={160}
                aria-valuemax={400}
                aria-valuenow={helpMenuWidth}
                tabIndex={0}
                onPointerDown={handleHelpMenuResizeStart}
                onKeyDown={handleHelpMenuResizeKeyDown}
                className="hidden w-1 shrink-0 cursor-col-resize touch-none border-x border-gray-200 bg-gray-100 outline-none hover:bg-blue-400 focus:bg-blue-500 sm:block"
              />
              <section className="min-h-0 min-w-0 flex-1" aria-label={activeHelpSection}>
                {activeHelpSection === "help" ? (
                  <iframe
                    src="/help"
                    title="Help page"
                    className="h-full w-full border-0"
                  />
                ) : activeHelpSection === "hejiaye" ? (
                  <div className="h-full overflow-auto bg-gray-50 p-4 sm:p-8">
                    <article className="mx-auto max-w-2xl rounded-lg border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
                      <h1 className="text-2xl font-semibold text-gray-900">Hejiaye</h1>
                      <p className="mt-2 text-gray-700">Harmonica player Hejiayi</p>
                      <p className="mt-6 text-sm text-gray-500">More details coming soon.</p>
                    </article>
                  </div>
                ) : (
                  <iframe
                    src={`/famous-players/${activeHelpSection}`}
                    title={
                      HELP_SECTIONS.find((section) => section.id === activeHelpSection)?.label
                      ?? activeHelpSection
                    }
                    className="h-full w-full border-0"
                  />
                )}
              </section>
            </div>
          </div>
        </dialog>
      </div>
    </main>
  );
}
