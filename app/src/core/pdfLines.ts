/** Textstücke einer PDF-Seite (wie von pdf.js geliefert) zu Zeilen zusammensetzen. Funktioniert auch bei gedrehten Seiten. */
export interface PdfItem { str: string; transform: number[] }

export function itemsToLines(items: PdfItem[]): string[] {
  const parts = items
    .filter(i => i.str && i.str.trim())
    .map(i => {
      const [a, b, , , x, y] = i.transform;
      const len = Math.hypot(a, b) || 1;
      const ux = a / len, uy = b / len; // Leserichtung
      return { s: i.str.trim(), along: x * ux + y * uy, perp: -x * uy + y * ux, size: len };
    });
  parts.sort((p, q) => q.perp - p.perp || p.along - q.along);
  const lines: { perp: number; size: number; items: typeof parts }[] = [];
  for (const p of parts) {
    const l = lines.find(l => Math.abs(l.perp - p.perp) < Math.max(1.5, Math.min(l.size, p.size) * 0.4));
    if (l) l.items.push(p); else lines.push({ perp: p.perp, size: p.size, items: [p] });
  }
  lines.sort((p, q) => q.perp - p.perp);
  return lines.map(l => l.items.sort((p, q) => p.along - q.along).map(p => p.s).join(" "));
}
