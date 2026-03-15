import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Sentinel Curator DAO
        </h1>
        <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">
          キュレーターがドメインの信頼性を投票し、ホワイトリスト・ブラックリストを管理するDAOです。
        </p>
      </div>
      <ul className="flex flex-wrap gap-4">
        <li>
          <Link
            href="/search"
            className="rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            検索
          </Link>
        </li>
        <li>
          <Link
            href="/proposals"
            className="rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            提案
          </Link>
        </li>
        <li>
          <Link
            href="/votes"
            className="rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            投票
          </Link>
        </li>
        <li>
          <Link
            href="/dashboard"
            className="rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            ダッシュボード
          </Link>
        </li>
      </ul>
    </div>
  );
}
