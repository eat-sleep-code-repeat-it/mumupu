"use client";

import { useEffect, useMemo, useState } from "react";

export interface RisaVideo {
  video_id: string;
  title: string | null;
  video_url: string;
  short_url: string;
  published_at: string | null;
  broadcast_at: string | null;
  duration_seconds: number | null;
  duration_formatted: string | null;
  description: string | null;
  thumbnail_url: string | null;
  view_count: number | null;
  like_count: number | null;
  channel_name: string | null;
  video_type: "Regular" | "Short" | "Livestream" | "Archived livestream" | null;
  is_live: number;
  collection_date: string | null;
  metadata_status: "Complete" | "Partial" | "Unavailable";
  source_sections: string | null;
  unavailable: number;
}

interface Props {
  videos: RisaVideo[];
  readError: string | null;
}

const copy = {
  eyebrow: "YouTube データベース",
  description: "南里沙公式チャンネルから収集した公開メタデータです。タイトル、説明、動画IDで検索し、種類や取得状況で絞り込めます。",
  discovered: "登録動画数",
  complete: "取得完了",
  incomplete: "取得未完了",
  unavailable: "利用不可",
  search: "検索",
  searchPlaceholder: "タイトル、説明、動画ID",
  type: "種類",
  metadata: "取得状況",
  showing: "表示中",
  of: "/",
  videos: "件",
  published: "公開日",
  duration: "長さ",
  unknownType: "不明",
  open: "YouTubeで見る",
  thumbnailUnavailable: "サムネイルを利用できません",
  dataError: "データを読み込めません",
};

const typeLabels: Record<string, string> = {
  All: "すべて",
  Regular: "通常動画",
  Short: "ショート",
  Livestream: "ライブ配信",
  "Archived livestream": "ライブ配信アーカイブ",
  Unavailable: "利用不可",
};

const statusLabels: Record<string, string> = {
  All: "すべて",
  Complete: "完了",
  Partial: "一部取得",
  Unavailable: "利用不可",
};

function shortDate(value: string | null): string {
  if (!value) return "不明";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toISOString().slice(0, 10);
}

export default function RisaMinamiClient({ videos, readError }: Props) {
  const [query, setQuery] = useState("");
  const [videoType, setVideoType] = useState("All");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return videos.filter((video) => {
      const matchesQuery =
        !normalizedQuery ||
        `${video.title ?? ""}\n${video.description ?? ""}\n${video.video_id}`
          .toLowerCase()
          .includes(normalizedQuery);
      const matchesType =
        videoType === "All" ||
        (videoType === "Unavailable"
          ? video.video_type == null
          : video.video_type === videoType);
      const matchesStatus =
        status === "All" || video.metadata_status === status;
      return matchesQuery && matchesType && matchesStatus;
    });
  }, [query, status, videoType, videos]);

  useEffect(() => {
    setPage(1);
  }, [query, status, videoType]);

  const pageSize = 30;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleVideos = filtered.slice((page - 1) * pageSize, page * pageSize);

  const complete = videos.filter((video) => video.metadata_status === "Complete").length;
  const incomplete = videos.length - complete;
  const unavailable = videos.filter((video) => video.unavailable === 1).length;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-sky-700">
            {copy.eyebrow}
          </p>
          <h1 className="text-3xl font-bold sm:text-4xl">南里沙 YouTube データベース</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
            {copy.description}
          </p>
        </header>

        {readError ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
            {copy.dataError}: {readError}
          </div>
        ) : (
          <>
            <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [copy.discovered, videos.length],
                [copy.complete, complete],
                [copy.incomplete, incomplete],
                [copy.unavailable, unavailable],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="text-2xl font-bold">{value}</div>
                  <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                  </div>
                </div>
              ))}
            </section>

            <section className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row">
              <label className="flex-1 text-sm font-medium">
                {copy.search}
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={copy.searchPlaceholder}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-sky-600"
                />
              </label>
              <label className="text-sm font-medium">
                {copy.type}
                <select
                  value={videoType}
                  onChange={(event) => setVideoType(event.target.value)}
                  className="mt-2 block rounded-lg border border-slate-300 px-3 py-2 font-normal"
                >
                  {["All", "Regular", "Short", "Livestream", "Archived livestream", "Unavailable"].map((type) => (
                    <option key={type} value={type}>{typeLabels[type]}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium">
                {copy.metadata}
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  className="mt-2 block rounded-lg border border-slate-300 px-3 py-2 font-normal"
                >
                  {["All", "Complete", "Partial", "Unavailable"].map((item) => (
                    <option key={item} value={item}>{statusLabels[item]}</option>
                  ))}
                </select>
              </label>
            </section>

            <p className="mb-3 text-sm text-slate-500">
              {copy.showing} {filtered.length} {copy.of} {videos.length} {copy.videos}
            </p>

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleVideos.map((video) => (
                <article key={video.video_id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  {video.thumbnail_url ? (
                    // YouTube thumbnails are public remote images.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={video.thumbnail_url}
                      alt=""
                      className="h-44 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-44 items-center justify-center bg-slate-100 text-sm text-slate-400">
                      {copy.thumbnailUnavailable}
                    </div>
                  )}
                  <div className="p-4">
                    <div className="mb-2 flex flex-wrap gap-2">
                      <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700">
                        {video.video_type ? typeLabels[video.video_type] : copy.unknownType}
                      </span>
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        video.metadata_status === "Complete"
                          ? "bg-emerald-50 text-emerald-700"
                          : video.metadata_status === "Unavailable"
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                      }`}>
                        {statusLabels[video.metadata_status]}
                      </span>
                    </div>
                    <h2 className="line-clamp-2 min-h-12 text-base font-semibold">
                      {video.title ?? "取得できません"}
                    </h2>
                    <p className="mt-3 line-clamp-4 text-sm leading-5 text-slate-600">
                      {video.description ?? "説明はありません。"}
                    </p>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <div>
                        <dt className="font-semibold text-slate-400">{copy.published}</dt>
                        <dd>{shortDate(video.published_at)}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-slate-400">{copy.duration}</dt>
                        <dd>{video.duration_formatted ?? "不明"}</dd>
                      </div>
                    </dl>
                    <a
                      href={video.video_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-block rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                    >
                      {copy.open}
                    </a>
                  </div>
                </article>
              ))}
            </section>
            {pageCount > 1 ? (
              <nav className="mt-6 flex items-center justify-center gap-3" aria-label="ページネーション">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  前へ
                </button>
                <span className="text-sm text-slate-600">
                  {page} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={page >= pageCount}
                  onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  次へ
                </button>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
