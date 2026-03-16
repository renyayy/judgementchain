"use client";

import { useEffect, useState } from "react";
import { getJson, postJson } from "@/lib/api";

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
  risk_score: number | null;
};

type VoteDistribution = {
  whitelist: number;
  blacklist: number;
  abstain: number;
  total_votes: number;
};

type VotesResponse = {
  distribution: VoteDistribution;
};

type ProposalsResponse = {
  proposals: Proposal[];
};

type VoteChoice = "whitelist" | "blacklist" | "abstain";

export default function VotesPage() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [distributions, setDistributions] = useState<
    Record<number, VoteDistribution>
  >({});
  const [loadingVotes, setLoadingVotes] = useState<Record<number, boolean>>({});

  const [selectedChoice, setSelectedChoice] = useState<
    Record<number, VoteChoice>
  >({});
  const [submittingVote, setSubmittingVote] = useState<
    Record<number, boolean>
  >({});
  const [voteError, setVoteError] = useState<Record<number, string | null>>({});

  async function loadProposals() {
    setLoadingList(true);
    setListError(null);
    try {
      const data = await getJson<ProposalsResponse>("/proposals", {
        status: "voting_active",
      });
      setProposals(data.proposals ?? []);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "提案一覧の取得に失敗しました。";
      setListError(message);
      setProposals([]);
    } finally {
      setLoadingList(false);
    }
  }

  async function loadVotes(proposalId: number) {
    setLoadingVotes((prev) => ({ ...prev, [proposalId]: true }));
    try {
      const data = await getJson<VotesResponse>(
        `/proposals/${proposalId}/votes`,
      );
      setDistributions((prev) => ({
        ...prev,
        [proposalId]: data.distribution,
      }));
    } catch (err) {
      // 分布取得失敗は致命的ではないので、エラー表示のみ
      setVoteError((prev) => ({
        ...prev,
        [proposalId]:
          err instanceof Error
            ? err.message
            : "投票分布の取得に失敗しました。",
      }));
    } finally {
      setLoadingVotes((prev) => ({ ...prev, [proposalId]: false }));
    }
  }

  useEffect(() => {
    void loadProposals();
  }, []);

  useEffect(() => {
    if (proposals.length === 0) return;
    for (const p of proposals) {
      void loadVotes(p.id);
    }
  }, [proposals]);

  async function handleVote(proposalId: number) {
    const choice = selectedChoice[proposalId];
    if (!choice) {
      setVoteError((prev) => ({
        ...prev,
        [proposalId]: "投票内容を選択してください。",
      }));
      return;
    }

    setSubmittingVote((prev) => ({ ...prev, [proposalId]: true }));
    setVoteError((prev) => ({ ...prev, [proposalId]: null }));

    try {
      await postJson(`/votes`, {
        proposal_id: proposalId,
        vote: choice,
      });
      await loadVotes(proposalId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "投票の送信に失敗しました。";
      setVoteError((prev) => ({ ...prev, [proposalId]: message }));
    } finally {
      setSubmittingVote((prev) => ({ ...prev, [proposalId]: false }));
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          投票
        </h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          プロファイリングレポートを確認し、ホワイトリスト・ブラックリスト・棄権のいずれかに投票できます。
        </p>
      </header>

      <section className="space-y-3" aria-label="投票可能な提案一覧">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
            投票受付中の提案
          </h2>
          <button
            type="button"
            onClick={() => void loadProposals()}
            disabled={loadingList}
            className="inline-flex h-8 items-center justify-center rounded-md border border-zinc-300 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:text-zinc-400 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900 dark:disabled:text-zinc-500"
          >
            {loadingList ? "更新中..." : "再読み込み"}
          </button>
        </div>

        {listError && (
          <p
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {listError}
          </p>
        )}

        {loadingList && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            提案一覧を読み込み中です…
          </p>
        )}

        {!loadingList && proposals.length === 0 && !listError && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            投票可能な提案は現在ありません。
          </p>
        )}

        {!loadingList && proposals.length > 0 && (
          <ul className="space-y-4">
            {proposals.map((p) => {
              const dist = distributions[p.id];
              const isLoadingVotes = loadingVotes[p.id];
              const isSubmitting = submittingVote[p.id];
              const error = voteError[p.id];
              const choice = selectedChoice[p.id];

              const total = dist?.total_votes ?? 0;

              const optionClass = (value: VoteChoice) =>
                `flex-1 rounded-md border px-3 py-2 text-center text-xs font-medium transition ${
                  choice === value
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                }`;

              return (
                <li
                  key={p.id}
                  className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                        >
                          {p.url}
                        </a>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          提案ID: {p.id} ・ 提出日時:{" "}
                          {new Date(p.submitted_at).toLocaleString("ja-JP")}
                        </p>
                      </div>
                      <div className="flex flex-col items-end text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                          リスクスコア: {p.risk_score ?? "未計算"}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                      <p>
                        プロファイリングレポートはバックエンドで集計されます。
                        詳細なSSL/WHOIS情報は今後の拡張で表示予定です。
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        あなたの投票
                      </p>
                      <div className="flex flex-col gap-2 md:flex-row">
                        <button
                          type="button"
                          className={optionClass("whitelist")}
                          onClick={() =>
                            setSelectedChoice((prev) => ({
                              ...prev,
                              [p.id]: "whitelist",
                            }))
                          }
                        >
                          ホワイトリスト
                        </button>
                        <button
                          type="button"
                          className={optionClass("blacklist")}
                          onClick={() =>
                            setSelectedChoice((prev) => ({
                              ...prev,
                              [p.id]: "blacklist",
                            }))
                          }
                        >
                          ブラックリスト
                        </button>
                        <button
                          type="button"
                          className={optionClass("abstain")}
                          onClick={() =>
                            setSelectedChoice((prev) => ({
                              ...prev,
                              [p.id]: "abstain",
                            }))
                          }
                        >
                          棄権
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleVote(p.id)}
                        className="inline-flex h-9 items-center justify-center rounded-md bg-zinc-900 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-500"
                      >
                        {isSubmitting ? "投票中..." : "投票を送信"}
                      </button>
                      {error && (
                        <p
                          role="alert"
                          className="text-xs text-red-600 dark:text-red-400"
                        >
                          {error}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        現在の投票分布
                      </p>
                      {isLoadingVotes && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          投票分布を読み込み中です…
                        </p>
                      )}
                      {!isLoadingVotes && dist && (
                        <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                          <div className="flex flex-wrap gap-2">
                            <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                              ホワイトリスト: {dist.whitelist}
                            </span>
                            <span className="rounded-full bg-red-100 px-3 py-1 text-red-800 dark:bg-red-900/40 dark:text-red-200">
                              ブラックリスト: {dist.blacklist}
                            </span>
                            <span className="rounded-full bg-zinc-100 px-3 py-1 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
                              棄権: {dist.abstain}
                            </span>
                          </div>
                          <p>合計投票数: {total}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

