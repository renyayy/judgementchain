import Link from "next/link";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/search", label: "検索" },
  { href: "/proposals", label: "提案" },
  { href: "/votes", label: "投票" },
  { href: "/dashboard", label: "ダッシュボード" },
];

export function Nav() {
  return (
    <nav className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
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
    </nav>
  );
}
