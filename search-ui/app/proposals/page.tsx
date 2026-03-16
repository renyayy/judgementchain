"use client";

import { FormEvent, useEffect, useState } from "react";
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
  staking_amount: string;
};

type ProposalsResponse = {
  proposals: Proposal[];
};

type CreateProposalResponse = {
  proposal_id: number;
};

const MIN_STAKING_DEFAULT = 1;

export default function ProposalsPage() {
  const [url, setUrl] = useState("");
  const [stakingAmount, setStakingAmount] = useState<string>("");
  const [minStaking] = useState<number>(MIN_STAKING_DEFAULT);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const isFormValid =
    url.trim().length > 0 &&
    stakingAmount !== "" &&
    Number(stakingAmount) >= minStaking;

  async function loadProposals() {
    setLoadingList(true);
    setListError(null);
    try {
      const data = await getJson<ProposalsResponse>("/proposals");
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

  useEffect(() => {
    void loadProposals();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isFormValid || submitting) return;

    setSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const body = {
        url: url.trim(),
        staking_amount: Number(stakingAmount),
      };
      const data = await postJson<CreateProposalResponse, typeof body>(
        "/proposals",
        body,
      );

      setSuccessMessage(
        `提案を送信しました。提案ID: ${data.proposal_id ?? "不明"}`,
      );
      setUrl("");
      setStakingAmount("");
      void loadProposals();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "提案の送信に失敗しました。";
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          提案一覧・提出
        </h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          新しいURLを提案して、キュレーターによる評価をリクエストできます。
        </p>
      </header>

      <section
        aria-label="提案提出フォーム"
        className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
      >
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
          新しい提案を提出
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          最小ステーキング額: {minStaking} TOKEN
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="proposal-url"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              URL
            </label>
            <input
              id="proposal-url"
              name="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              required
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-50 dark:focus:ring-zinc-50/20"
            />
          </div>

          <div>
            <label
              htmlFor="staking-amount"
              className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              ステーキング額
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="staking-amount"
                name="stakingAmount"
                type="number"
                min={minStaking}
                value={stakingAmount}
                onChange={(e) => setStakingAmount(e.target.value)}
                placeholder={String(minStaking)}
                required
                className="w-40 rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-50 dark:focus:ring-zinc-50/20"
              />
              <span className="text-sm text-zinc-600 dark:text-zinc-400">
                TOKEN
              </span>
            </div>
            {stakingAmount !== "" &&
              Number(stakingAmount) < minStaking && (
                <p
                  role="alert"
                  className="mt-1 text-xs text-red-600 dark:text-red-400"
                >
                  最小ステーキング額 {minStaking} TOKEN 以上を入力してください。
                </p>
              )}
          </div>

          <button
            type="submit"
            disabled={!isFormValid || submitting}
            className="inline-flex h-10 items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-500"
          >
            {submitting ? "送信中..." : "提案を送信"}
          </button>

          {submitError && (
            <p
              role="alert"
              className="text-sm text-red-600 dark:text-red-400"
            >
              {submitError}
            </p>
          )}
          {successMessage && (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              {successMessage}
            </p>
          )}
        </form>
      </section>

      <section aria-label="提案一覧" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
            提案一覧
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
            まだ提案はありません。最初の提案を送信してみましょう。
          </p>
        )}

        {!loadingList && proposals.length > 0 && (
          <ul className="space-y-3">
            {proposals.map((p) => (
              <li
                key={p.id}
                className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
              >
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
                      提案ID: {p.id} ・ ステーキング: {p.staking_amount} TOKEN
                    </p>
                  </div>
                  <div className="flex flex-col items-end text-xs text-zinc-500 dark:text-zinc-400">
                    <StatusBadge status={p.status} />
                    <span>
                      提出日時:{" "}
                      {new Date(p.submitted_at).toLocaleString("ja-JP")}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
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
      className={`mb-1 inline-flex rounded-full px-3 py-1 text-xs font-medium ${colorClasses}`}
    >
      {label}
    </span>
  );
}

