export type SortDir = "asc" | "desc";

/** Client-side sort helper. */
export function sortRows<T>(rows: T[], key: (r: T) => string | number, dir: SortDir): T[] {
  return [...rows].sort((a, b) => {
    const va = key(a);
    const vb = key(b);
    const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
    return dir === "asc" ? c : -c;
  });
}
