"use client";

import Link from "next/link";
import { useWallet } from "./WalletContext";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/search", label: "検索" },
  { href: "/proposals", label: "提案" },
  { href: "/votes", label: "投票" },
  { href: "/dashboard", label: "ダッシュボード" },
];

export function Nav() {
  const { address, connect, disconnect, connecting, error } = useWallet();

  const shortAddress =
    address && address.length > 10
      ? `${address.slice(0, 6)}...${address.slice(-4)}`
      : address;

  return (
    <nav className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="font-semibold text-zinc-900 dark:text-zinc-50"
          >
            Sentinel Curator DAO
          </Link>
          <ul className="flex gap-4">
            {navItems.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-3">
          {address ? (
            <>
              <span className="hidden text-xs text-zinc-600 sm:inline dark:text-zinc-400">
                {shortAddress}
              </span>
              <button
                type="button"
                onClick={disconnect}
                className="inline-flex h-8 items-center justify-center rounded-full border border-zinc-300 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                切断
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void connect()}
              disabled={connecting}
              className="inline-flex h-8 items-center justify-center rounded-full bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-500"
            >
              {connecting ? "接続中..." : "ウォレット接続"}
            </button>
          )}
        </div>
      </div>
      {error && (
        <div className="border-t border-zinc-200 bg-red-50 px-4 py-1 text-center text-xs text-red-700 dark:border-zinc-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}
    </nav>
  );
}
