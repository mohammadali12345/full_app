import { useMemo, useState } from "react";
import { api } from "../api/client";
import { shopifyAdminUrl } from "../config/shop";
import { useAsync } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Card, EmptyState, ErrorState, PageHeader, SearchInput, Skeleton, Tabs } from "../ui/primitives";
import { motion } from "framer-motion";
import { stagger } from "../ui/motion";
import { useToast } from "../ui/toastContext";

interface Collection {
  id: string;
  title: string;
  handle: string;
  description: string;
  image: string | null;
  products: Array<{ id: string; title: string; image: string; price: string }>;
}
interface MainCategory {
  title: string;
  subcategories: Collection[];
}

// Same grouping the admin used before (mirrors the app's category menu).
const MAIN_CATEGORIES: Record<string, string[]> = {
  SKINCARE: ["CLEANSERS", "EXFOLIATORS", "TONERS", "SERUMS", "SHEET MASKS", "EYE CREAMS", "MOISTURIZERS", "SKINCARE KITS", "LIP CARE"],
  "BODY & HAIR": ["BODY", "HAIR", "BODY CARE", "HAIR CARE"],
  MAKEUP: ["MAKEUP", "COSMETICS", "BEAUTY"],
  BRANDS: [
    "ANUA", "BEAUTY OF JOSEON", "CELIMAX", "COXIR", "COSRX", "ETUDE HOUSE", "K-SECRET", "LA NEIGE", "HARUHARU WONDER", "ISNTREE",
    "MARY & MAY", "MEDICUBE", "MIXSOON", "PURITO", "ROUND LAB", "SKIN1004", "SOME BY MI", "TIRTIR", "TORRIDEN",
  ],
};

function organizeCollections(collections: Collection[]): MainCategory[] {
  const organized: MainCategory[] = [];
  const used = new Set<string>();
  for (const [mainTitle, subTitles] of Object.entries(MAIN_CATEGORIES)) {
    const subs: Collection[] = [];
    for (const sub of subTitles) {
      for (const c of collections) {
        const t = c.title.toUpperCase();
        if (!used.has(c.id) && (t.includes(sub) || sub.includes(t))) {
          used.add(c.id);
          subs.push(c);
        }
      }
    }
    for (const c of collections) {
      if (!used.has(c.id) && c.title.toUpperCase().includes(mainTitle)) {
        used.add(c.id);
        subs.push(c);
      }
    }
    if (subs.length) organized.push({ title: mainTitle, subcategories: subs.sort((a, b) => a.title.localeCompare(b.title)) });
  }
  const rest = collections.filter((c) => !used.has(c.id));
  if (rest.length) organized.push({ title: "SHOP ALL", subcategories: rest.sort((a, b) => a.title.localeCompare(b.title)) });
  return organized;
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s|&)\S/g, (m) => m.toUpperCase());

export default function Collections() {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(
    () => api.get("/shopify/categories?products=3&collections=250").then((r) => (Array.isArray(r.data) ? (r.data as Collection[]) : [])),
    []
  );
  const groups = useMemo(() => organizeCollections(data ?? []), [data]);
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const active = selected ?? groups[0]?.title ?? "";
  const term = q.trim().toLowerCase();
  const visible = (term ? groups.flatMap((g) => g.subcategories) : (groups.find((g) => g.title === active)?.subcategories ?? [])).filter(
    (c) => !term || c.title.toLowerCase().includes(term) || c.handle.includes(term)
  );

  // Clipboard only (no server call): handles are what a push notification's "open collection" target uses.
  const copyHandle = async (handle: string) => {
    try {
      await navigator.clipboard.writeText(handle);
      toast({ tone: "success", title: "Handle copied", detail: handle });
    } catch {
      toast({ tone: "error", title: "Couldn’t copy", detail: "Select the handle and copy it manually." });
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Commerce · app category menu"
        title="Collections"
        description="Shopify collections as the app groups them in its category menu. Use a collection’s handle when a push notification should open it."
        actions={<SearchInput className="w-full md:w-64" value={q} onChange={setQ} placeholder="Find a collection" aria-label="Find a collection" />}
      />

      {error && !data ? (
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      ) : loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[236px]" />
          ))}
        </div>
      ) : (
        <>
          {!term ? (
            <Tabs value={active} onChange={setSelected} tabs={groups.map((g) => ({ value: g.title, label: titleCase(g.title), count: g.subcategories.length }))} />
          ) : (
            <p className="mb-4 text-sm text-fg-subtle">
              <span className="num">{visible.length}</span> collection{visible.length === 1 ? "" : "s"} match “{q}”
            </p>
          )}
          {visible.length === 0 ? (
            <Card>
              <EmptyState icon="collections" title="No collections here" description={term ? "Try another name or handle." : undefined} />
            </Card>
          ) : (
            <motion.div key={term ? "search" : active} variants={stagger.parent} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((c) => {
                const tiles = (c.products.length ? c.products : [{ id: "x", image: c.image ?? "", title: "", price: "" }]).slice(0, 3);
                return (
                  <motion.article
                    key={c.id}
                    variants={stagger.child}
                    className="lit group flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-card transition-shadow duration-200 hover:shadow-lift"
                  >
                    <div className="grid h-28 grid-cols-3 gap-px border-b border-line-soft bg-line-soft">
                      {tiles.map((p, i) =>
                        p.image ? (
                          <img
                            key={p.id + i}
                            src={p.image}
                            alt=""
                            loading="lazy"
                            className="h-full w-full bg-white object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div key={i} className="flex items-center justify-center bg-sunken text-fg-faint">
                            <Icon name="image" size={18} />
                          </div>
                        )
                      )}
                      {Array.from({ length: 3 - tiles.length }).map((_, i) => (
                        <div key={`pad-${i}`} className="bg-sunken" />
                      ))}
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-md font-semibold leading-snug text-fg">{c.title}</h3>
                        <a
                          href={shopifyAdminUrl("collections", c.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="-mr-1 -mt-0.5 shrink-0 rounded-sm p-1.5 text-fg-subtle transition-colors hover:bg-hover hover:text-fg"
                          aria-label={`Open ${c.title} in Shopify`}
                          title="Open in Shopify"
                        >
                          <Icon name="external" size={14} />
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyHandle(c.handle)}
                        className="group/h mt-1.5 inline-flex max-w-full items-center gap-1.5 self-start rounded-[5px] bg-sunken px-1.5 py-0.5 text-left ring-1 ring-inset ring-line-soft transition-colors hover:ring-line-strong"
                        aria-label={`Copy handle ${c.handle}`}
                        title="Copy handle"
                      >
                        <span className="num truncate text-xs text-fg-muted">{c.handle}</span>
                        <Icon name="copy" size={12} className="shrink-0 text-fg-faint group-hover/h:text-fg" />
                      </button>
                      {c.products.length ? (
                        <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft text-sm">
                          {c.products.slice(0, 3).map((p) => (
                            <li key={p.id} className="flex justify-between gap-3 py-1.5">
                              <span className="truncate text-fg-muted">{p.title}</span>
                              <span className="num shrink-0 text-fg-subtle">{p.price}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 border-t border-line-soft pt-2 text-sm text-fg-subtle">No products in preview</p>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
