/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { FormEvent, useMemo, useState } from "react";
import { getJson } from "@/lib/api";

type SearchResult = {
  id: number;
  url: string;
  domain: string;
  trust_score: number;
  vote_count: number;
  last_classified: string | null;
};

type SearchResponse = {
  results: SearchResult[];
  total_count: number;
};

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("");
  const [minTrust, setMinTrust] = useState<number | "">("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalPages = useMemo(
    () => (total > 0 ? Math.ceil(total / pageSize) : 0),
    [total, pageSize],
  );

  async function runSearch(nextPage = 1) {
    if (!query.trim() && !domain.trim()) {
      setError("検索クエリまたはドメインを入力してください。");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await getJson<SearchResponse>("/search", {
        q: query.trim(),
        domain: domain.trim() || undefined,
        min_trust_score:
          typeof minTrust === "number" ? String(minTrust) : undefined,
        page: String(nextPage),
        limit: String(pageSize),
      });

      setResults(data.results);
      setTotal(data.total_count);
      setPage(nextPage);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "検索に失敗しました。";
      setError(message);
      setResults([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch(1);
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          ホワイトリスト検索
        </h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          ドメインやキーワードでホワイトリストに登録されたURLを検索できます。
        </p>
      </header>

      <section
        aria-label="ホワイトリスト検索フォーム"
        className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
      >
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 md:flex-row md:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="query"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              検索クエリ
            </label>
            <input
              id="query"
              name="query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="例: example.com やキーワード"
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-50 dark:focus:ring-zinc-50/20"
            />
          </div>

          <div className="w-full md:w-56">
            <label
              htmlFor="domain"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              ドメイン
            </label>
            <input
              id="domain"
              name="domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="例: example.com"
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-50 dark:focus:ring-zinc-50/20"
            />
          </div>

          <div className="w-full md:w-40">
            <label
              htmlFor="minTrust"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              最小信頼スコア
            </label>
            <input
              id="minTrust"
              name="minTrust"
              type="number"
              min={0}
              max={100}
              value={minTrust}
              onChange={(e) => {
                const value = e.target.value;
                if (value === "") {
                  setMinTrust("");
                } else {
                  setMinTrust(Number(value));
                }
              }}
              placeholder="0〜100"
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-50 dark:focus:ring-zinc-50/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-500"
          >
            {loading ? "検索中..." : "検索"}
          </button>
        </form>
        {error && (
          <p
            role="alert"
            className="mt-3 text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}
      </section>

      <section aria-label="検索結果">
        {loading && (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            検索結果を読み込み中です…
          </div>
        )}

        {!loading && results.length === 0 && total === 0 && !error && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            検索条件を入力して「検索」を押してください。
          </p>
        )}

        {!loading && results.length === 0 && total === 0 && query && !error && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            条件に一致するURLは見つかりませんでした。
          </p>
        )}

        {!loading && results.length > 0 && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {total} 件中 {(page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, total)} 件を表示
            </p>
            <ul className="space-y-3">
              {results.map((item) => (
                <li
                  key={item.id ?? item.url}
                  className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                      >
                        {item.url}
                      </a>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.domain}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                        信頼スコア: {item.trust_score ?? "-"}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-3 py-1 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        投票数: {item.vote_count ?? 0}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        最終分類:{" "}
                        {item.last_classified
                          ? new Date(item.last_classified).toLocaleString()
                          : "未分類"}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-sm">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => void runSearch(page - 1)}
                  className="inline-flex items-center rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:text-zinc-400 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900 dark:disabled:text-zinc-500"
                >
                  前へ
                </button>
                <span className="text-zinc-500 dark:text-zinc-400">
                  ページ {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => void runSearch(page + 1)}
                  className="inline-flex items-center rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:text-zinc-400 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900 dark:disabled:text-zinc-500"
                >
                  次へ
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

