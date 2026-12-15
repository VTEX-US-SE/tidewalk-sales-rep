import Link from "next/link";

/** Tidewalk wordmark: a wave symbol + name, in the reference store's logo proportions. */
export function Logo({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  const color = tone === "dark" ? "text-brand" : "text-white";
  return (
    <Link href="/" aria-label="Tidewalk Sales Rep home" className={`inline-flex items-center gap-2 ${color} ${className}`}>
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="currentColor" />
        <path
          d="M6 18c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3"
          stroke={tone === "dark" ? "#e8b44a" : "#123c32"}
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M6 23c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3" stroke={tone === "dark" ? "#fff" : "#123c32"} strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".85" />
      </svg>
      <span className="font-display text-[1.35rem] font-semibold tracking-tight">
        Tidewalk<span className="ml-1 hidden text-sm font-normal opacity-70 sm:inline">Sales Rep</span>
      </span>
    </Link>
  );
}
