"use client";

import { useEffect, useState } from "react";
import { getJson } from "@/lib/api";

type ProposalStatus =
  | "awaiting_profiling"
  | "profiling"
  | "voting_active"
  | "finalized"
  | string;

type Proposal = {
  id: number;
  url: string;
  status: ProposalStatus;
  submitted_at: string;
  classification: "whitelist" | "blacklist" | "unresolved" | null;
};

type ProposalsResponse = {
  proposals: Proposal[];
};

type RewardsResponse = {
  total_reward_pool: string;
  distribution: Array<{
    address: string;
    amount: string;
    role: "proposer" | "voter";
  }>;
};

export default function DashboardPage() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedProposalId, setSelectedProposalId] = useState<number | null>(
    null,
  );
  const [rewards, setRewards] = useState<RewardsResponse | null>(null);
  const [loadingRewards, setLoadingRewards] = useState(false);
  const [rewardsError, setRewardsError] = useState<string | null>(null);

  async function loadProposals() {
    setLoading(true);
    setError(null);
    try {
      const data = await getJson<ProposalsResponse>("/proposals");
      setProposals(data.proposals ?? []);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "提案一覧の取得に失敗しました。";
      setError(message);
      setProposals([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadRewards(proposalId: number) {
    setSelectedProposalId(proposalId);
    setRewards(null);
    setRewardsError(null);
    setLoadingRewards(true);
    try {
      const data = await getJson<RewardsResponse>(
        `/proposals/${proposalId}/rewards`,
      );
      setRewards(data);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "報酬情報の取得に失敗しました。";
      setRewardsError(message);
    } finally {
      setLoadingRewards(false);
    }
  }

  useEffect(() => {
    void loadProposals();
  }, []);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          ダッシュボード
        </h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          提案のステータスや報酬情報を一覧で確認できます。
        </p>
      </header>

      <section className="space-y-3" aria-label="提案ステータス一覧">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
            提案ステータス
          </h2>
          <button
            type="button"
            onClick={() => void loadProposals()}
            disabled={loading}
            className="inline-flex h-8 items-center justify-center rounded-md border border-zinc-300 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:text-zinc-400 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900 dark:disabled:text-zinc-500"
          >
            {loading ? "更新中..." : "再読み込み"}
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        {loading && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            提案一覧を読み込み中です…
          </p>
        )}

        {!loading && proposals.length === 0 && !error && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            まだ提案はありません。
          </p>
        )}

        {!loading && proposals.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  <th className="px-4 py-2">提案ID</th>
                  <th className="px-4 py-2">URL</th>
                  <th className="px-4 py-2">ステータス</th>
                  <th className="px-4 py-2">分類結果</th>
                  <th className="px-4 py-2">提出日時</th>
                  <th className="px-4 py-2 text-right">報酬</th>
                </tr>
              </thead>
              <tbody>
                {proposals.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                  >
                    <td className="px-4 py-2 text-xs text-zinc-700 dark:text-zinc-200">
                      {p.id}
                    </td>
                    <td className="max-w-xs px-4 py-2 text-xs text-zinc-700 dark:text-zinc-200">
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        className="line-clamp-1 hover:underline"
                      >
                        {p.url}
                      </a>
                    </td>
                    <td className="px-4 py-2 text-xs text-zinc-700 dark:text-zinc-200">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-2 text-xs text-zinc-700 dark:text-zinc-200">
                      <ClassificationBadge classification={p.classification} />
                    </td>
                    <td className="px-4 py-2 text-xs text-zinc-700 dark:text-zinc-200">
                      {new Date(p.submitted_at).toLocaleString("ja-JP")}
                    </td>
                    <td className="px-4 py-2 text-right text-xs">
                      <button
                        type="button"
                        onClick={() => void loadRewards(p.id)}
                        className="rounded-md border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        詳細
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="space-y-3"
        aria-label="選択中の提案の報酬情報"
      >
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
          報酬情報
        </h2>
        {!selectedProposalId && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            上の一覧から「詳細」ボタンを押すと、報酬情報が表示されます。
          </p>
        )}

        {selectedProposalId && (
          <div className="rounded-lg border border-zinc-200 bg-white p-4 text-sm shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              提案ID: {selectedProposalId}
            </p>
            {loadingRewards && (
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                報酬情報を読み込み中です…
              </p>
            )}
            {rewardsError && (
              <p
                role="alert"
                className="mt-2 text-sm text-red-600 dark:text-red-400"
              >
                {rewardsError}
              </p>
            )}
            {!loadingRewards && rewards && (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-zinc-700 dark:text-zinc-200">
                  報酬プール合計: {rewards.total_reward_pool}
                </p>
                <div>
                  <p className="mb-1 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    分配内訳
                  </p>
                  <ul className="space-y-1 text-xs text-zinc-700 dark:text-zinc-200">
                    {rewards.distribution.map((item, idx) => (
                      <li
                        key={`${item.address}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
                      >
                        <div className="flex flex-col">
                          <span className="font-mono text-[11px]">
                            {item.address}
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.role === "proposer" ? "提案者" : "投票者"}
                          </span>
                        </div>
                        <span className="text-[12px] font-medium">
                          {item.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function StatusBadge({ status }: { status: ProposalStatus }) {
  const labelMap: Record<ProposalStatus, string> = {
    awaiting_profiling: "プロファイリング待ち",
    profiling: "プロファイリング中",
    voting_active: "投票受付中",
    finalized: "確定済み",
  };

  const label = labelMap[status] ?? status;

  const colorClasses =
    status === "voting_active"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
      : status === "finalized"
        ? "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
        : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200";

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${colorClasses}`}
    >
      {label}
    </span>
  );
}

function ClassificationBadge({
  classification,
}: {
  classification: Proposal["classification"];
}) {
  if (!classification) {
    return (
      <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
        未分類
      </span>
    );
  }

  if (classification === "whitelist") {
    return (
      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
        ホワイトリスト
      </span>
    );
  }

  if (classification === "blacklist") {
    return (
      <span className="rounded-full bg-red-100 px-3 py-1 text-xs text-red-800 dark:bg-red-900/40 dark:text-red-200">
        ブラックリスト
      </span>
    );
  }

  return (
    <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
      結論不可
    </span>
  );
}

