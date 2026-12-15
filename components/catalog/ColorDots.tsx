import type { ProductSummary } from "@/lib/contract";

/** Round color swatches with a white ring and a gray outline (B2B store style), then "+N". */
export function ColorDots({ colors, max = 6, size = 18 }: { colors: ProductSummary["colors"]; max?: number; size?: number }) {
  if (!colors.length) return null;
  const shown = colors.slice(0, max);
  const rest = colors.length - shown.length;
  return (
    <ul className="flex flex-wrap items-center gap-1.5" aria-label={`${colors.length} ${colors.length === 1 ? "color" : "colors"}`}>
      {shown.map((c) => (
        <li key={c.name}>
          <Dot color={c} size={size} />
        </li>
      ))}
      {rest > 0 && <li className="text-xs text-muted">+{rest}</li>}
    </ul>
  );
}

export function Dot({ color, size = 18 }: { color: { name: string; hex?: string; image?: string }; size?: number }) {
  const style = color.image
    ? { backgroundImage: `url(${color.image})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: color.hex ?? "#d4d4d4" };
  return (
    <span
      role="img"
      aria-label={color.name}
      title={color.name}
      className="block shrink-0 rounded-full border-2 border-white ring-1 ring-line-strong"
      style={{ width: size, height: size, ...style }}
    />
  );
}
