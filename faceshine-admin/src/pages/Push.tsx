import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { api } from "../api/client";
import PushTestSend from "../components/PushTestSend";
import BroadcastConfirmDialog from "../components/BroadcastConfirmDialog";
import {
  AUDIENCE_NOT_FILTERED,
  contentSignature,
  createSendGuard,
  deliveryStages,
  describeBroadcastError,
  describeBroadcastOutcome,
  describeErrorCodes,
  historyStatus,
  newIdempotencyKey,
  type BroadcastPreview,
  type BroadcastResponse,
  type Outcome,
} from "../lib/broadcast";
import { apiErrorMessage } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Badge, Button, Card, Counter, EmptyState, ErrorState, Field, Input, Notice, PageHeader, SearchInput, Segmented, Select, Spinner, Textarea } from "../ui/primitives";
import { cx } from "../ui/cx";
import { MobileList, MobileSkeleton, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { SPRING } from "../ui/motion";
import { useToast } from "../ui/toastContext";
import { fmtDateTime, fmtNumber, fmtRelative } from "../ui/format";

interface PushNotification {
  id: string;
  title: string;
  message: string;
  sentAt: string;
  userId?: string;
  success: boolean;
  error?: string;
  audience?: string;
  category?: string;
  delivered?: number;
  opened?: number;
  /** sending | sent | failed | interrupted */
  state?: "sending" | "sent" | "failed" | "interrupted";
  partial?: boolean;
  acceptedCount?: number;
  failedCount?: number;
  totalCount?: number;
  ticketErrors?: Record<string, number>;
  receipts?: {
    checkedAt: string;
    deliveredToProvider: number;
    pending: number;
    errors: Record<string, number>;
    removedDeadTokens: number;
  } | null;
}

type Category = "promotion" | "order" | "loyalty" | "general" | "abandoned_cart" | "back_in_stock" | "flash_sale" | "birthday" | "anniversary" | "review_request";
type Audience = "all" | "loyalty" | "recent" | "high_value" | "inactive" | "new_users";
type PushActionType = "general" | "product" | "collection" | "external_url";
type ProductOption = { id: string; title: string; handle: string; image?: string | null; status?: string };
type CollectionOption = { id: string; handle: string; title: string; image?: string | null };
type CursorPageInfo = { hasNextPage: boolean; endCursor: string | null };

interface NotificationTemplate {
  id: string;
  name: string;
  title: string;
  message: string;
  category: Category;
  action: PushActionType;
}

/**
 * Broadcast templates only. Per-customer messages (order shipped, points earned, birthday, abandoned
 * cart) were removed: a broadcast reaches every device, so those texts would be wrong for almost everyone.
 * [Brackets] mark text that must be replaced before sending.
 */
const TEMPLATES: NotificationTemplate[] = [
  { id: "new_arrival", name: "New arrival", title: "New in: [product name]", message: "Just landed at FaceShine — [one-line benefit]. Tap to take a look.", category: "promotion", action: "product" },
  { id: "back_in_stock", name: "Back in stock", title: "[Product name] is back", message: "It sold out fast last time. Get yours while it's in stock.", category: "back_in_stock", action: "product" },
  { id: "collection_offer", name: "Collection offer", title: "[X]% off [collection]", message: "Save on [collection] until [day]. Tap to shop the edit.", category: "flash_sale", action: "collection" },
  { id: "seasonal", name: "Seasonal edit", title: "Your [season] skincare edit", message: "Refresh your routine with formulas picked for [season].", category: "promotion", action: "collection" },
  { id: "loyalty_reminder", name: "Loyalty reminder", title: "Your points are waiting", message: "Check your FaceShine rewards balance in the app and redeem on your next order.", category: "loyalty", action: "general" },
  { id: "review_request", name: "Review request", title: "How is your routine going?", message: "Tell us what you think of your recent FaceShine picks — it helps others choose.", category: "review_request", action: "general" },
];

const CATEGORY_LABEL: Record<Category, string> = {
  general: "General",
  promotion: "Promotion",
  loyalty: "Loyalty",
  order: "Order update",
  abandoned_cart: "Cart reminder",
  back_in_stock: "Back in stock",
  flash_sale: "Flash sale",
  birthday: "Birthday",
  anniversary: "Anniversary",
  review_request: "Review request",
};
const AUDIENCE_LABEL: Record<Audience, string> = {
  all: "All Users",
  loyalty: "Loyalty Members",
  recent: "Recent Customers",
  high_value: "High Value Customers",
  inactive: "Inactive Users",
  new_users: "New Users",
};
const getAudienceDescription = (a: string) => AUDIENCE_LABEL[a as Audience] ?? "All Users";

const TONE_TO_BADGE = { success: "success", error: "danger", warning: "warning", info: "info" } as const;

export default function Push() {
  const toast = useToast();
  const [notifications, setNotifications] = useState<PushNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  // Form
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetUsers, setTargetUsers] = useState<Audience>("all");
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [category, setCategory] = useState<Category>("general");
  const [actionType, setActionType] = useState<PushActionType>("general");
  const [imageUrl, setImageUrl] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [productId, setProductId] = useState("");
  const [collectionHandle, setCollectionHandle] = useState("");
  const [productOptions, setProductOptions] = useState<ProductOption[]>([]);
  const [collectionOptions, setCollectionOptions] = useState<CollectionOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingCollections, setLoadingCollections] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [collectionSearch, setCollectionSearch] = useState("");
  const [productPageInfo, setProductPageInfo] = useState<CursorPageInfo>({ hasNextPage: false, endCursor: null });
  const [collectionPageInfo, setCollectionPageInfo] = useState<CursorPageInfo>({ hasNextPage: false, endCursor: null });
  const [formError, setFormError] = useState<string | null>(null);

  // Broadcast safety: one request at a time, explicit confirmation with the real recipient count,
  // and one idempotency key per message so retries can never send twice.
  const sendGuard = useRef(createSendGuard());
  const idempotency = useRef<{ signature: string; key: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingData, setPendingData] = useState<Record<string, unknown> | null>(null);
  const [preview, setPreview] = useState<BroadcastPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [repeatWarning, setRepeatWarning] = useState<string | null>(null);
  const [sendResult, setSendResult] = useState<Outcome | null>(null);
  // Current reach for the composer header (read-only count; the confirm dialog fetches its own fresh count).
  const [reach, setReach] = useState<BroadcastPreview | null>(null);
  const [reachError, setReachError] = useState(false);

  useEffect(() => {
    void loadNotifications();
    api
      .get<BroadcastPreview>("/admin/push/broadcast/preview")
      .then((r) => setReach(r.data))
      .catch(() => setReachError(true));
  }, []);

  useEffect(() => {
    if (actionType !== "product") return;
    const timer = setTimeout(() => void loadProductOptions({ search: productSearch, reset: true }), 300);
    return () => clearTimeout(timer);
  }, [actionType, productSearch]);

  useEffect(() => {
    if (actionType !== "collection") return;
    const timer = setTimeout(() => void loadCollectionOptions({ search: collectionSearch, reset: true }), 300);
    return () => clearTimeout(timer);
  }, [actionType, collectionSearch]);

  const loadNotifications = async () => {
    try {
      const response = await api.get("/admin/push/history");
      setNotifications(response.data);
      setHistoryError(null);
    } catch (error) {
      setHistoryError(apiErrorMessage(error, "Failed to load push history"));
    } finally {
      setLoading(false);
    }
  };

  const loadProductOptions = async (opts?: { search?: string; after?: string | null; reset?: boolean }) => {
    try {
      setLoadingProducts(true);
      const res = await api.get<{ products?: ProductOption[]; pageInfo?: CursorPageInfo }>("/admin/products", {
        params: { search: opts?.search?.trim() || undefined, first: 20, after: opts?.after || undefined, storefrontOnly: true },
      });
      const incoming = Array.isArray(res.data?.products) ? res.data.products : [];
      setProductOptions((prev) => {
        if (opts?.reset) return incoming;
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
      setProductPageInfo({ hasNextPage: Boolean(res.data?.pageInfo?.hasNextPage), endCursor: res.data?.pageInfo?.endCursor ?? null });
    } catch {
      if (opts?.reset) setProductOptions([]);
      setProductPageInfo({ hasNextPage: false, endCursor: null });
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadCollectionOptions = async (opts?: { search?: string; after?: string | null; reset?: boolean }) => {
    try {
      setLoadingCollections(true);
      const res = await api.get<{ collections?: CollectionOption[]; pageInfo?: CursorPageInfo }>("/admin/collections", {
        params: { search: opts?.search?.trim() || undefined, first: 20, after: opts?.after || undefined },
      });
      const incoming = Array.isArray(res.data?.collections) ? res.data.collections : [];
      setCollectionOptions((prev) => {
        if (opts?.reset) return incoming;
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
      setCollectionPageInfo({ hasNextPage: Boolean(res.data?.pageInfo?.hasNextPage), endCursor: res.data?.pageInfo?.endCursor ?? null });
    } catch {
      if (opts?.reset) setCollectionOptions([]);
      setCollectionPageInfo({ hasNextPage: false, endCursor: null });
    } finally {
      setLoadingCollections(false);
    }
  };

  /** Validated payload for the current form, or null (with a message) when something is missing. */
  const buildPayload = (): Record<string, unknown> | null => {
    const fail = (m: string) => {
      setFormError(m);
      return null;
    };
    if (!title.trim() || !message.trim()) return fail("Fill in the title and the message.");
    if (/\[[^\]]+\]/.test(title + message)) return fail("Replace the [bracketed] template text before sending.");
    if (actionType === "product" && !productId.trim()) return fail("Choose the product the notification should open.");
    if (actionType === "collection" && !collectionHandle.trim()) return fail("Choose the collection the notification should open.");
    if (actionType === "external_url" && !/^https?:\/\//i.test(actionUrl.trim())) return fail("Provide a link starting with https://");
    const image = imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {};
    if (actionType === "product") {
      const selected = productOptions.find((p) => p.id === productId);
      const selectedId = selected?.id?.trim() || productId.trim();
      if (!selectedId.startsWith("gid://shopify/Product/")) return fail("The selected product ID is invalid. Re-select a product from the list.");
      return { destination: "product", productId: selectedId, ...image };
    }
    if (actionType === "collection") return { destination: "collection", collectionHandle: collectionHandle.trim(), ...image };
    if (actionType === "external_url") return { actionUrl: actionUrl.trim(), ...image };
    // General: opens the message screen in the app. The category is a label only (never "category",
    // which published app versions misread as a collection).
    return { destination: "general", notificationCategory: category, ...image };
  };

  const resetForm = () => {
    setTitle("");
    setMessage("");
    setTargetUsers("all");
    setCategory("general");
    setActionType("general");
    setImageUrl("");
    setActionUrl("");
    setProductId("");
    setProductSearch("");
    setCollectionHandle("");
    setCollectionSearch("");
    setSelectedTemplate("");
    setFormError(null);
  };

  /** Step 1: validate, then show the confirmation with the real recipient count. Sends nothing. */
  const openConfirm = async () => {
    if (sendGuard.current.busy) return;
    setFormError(null);
    const data = buildPayload();
    if (!data) return;
    setPendingData(data);
    setRepeatWarning(null);
    setSendResult(null);
    setConfirmOpen(true);
    setPreview(null);
    setPreviewError(null);
    setLoadingPreview(true);
    try {
      const res = await api.get<BroadcastPreview>("/admin/push/broadcast/preview");
      setPreview(res.data);
    } catch {
      setPreviewError("Could not count recipients, so sending is disabled. Try again in a moment.");
    } finally {
      setLoadingPreview(false);
    }
  };

  /** Step 2: send once. Same content keeps the same idempotency key, so retries never send twice. */
  const confirmSend = async () => {
    if (!pendingData || !sendGuard.current.tryStart()) return;
    setSending(true);
    const repeat = Boolean(repeatWarning);
    const signature = contentSignature(title, message, pendingData);
    if (repeat || !idempotency.current || idempotency.current.signature !== signature) {
      idempotency.current = { signature, key: newIdempotencyKey() };
    }
    try {
      const res = await api.post<BroadcastResponse>(
        "/admin/push/broadcast",
        { title, body: message, data: pendingData, idempotencyKey: idempotency.current.key, ...(repeat ? { allowRepeat: true } : {}) },
        { timeout: 60000 }
      );
      const outcome = describeBroadcastOutcome(res.data ?? {});
      setSendResult(outcome);
      setConfirmOpen(false);
      setRepeatWarning(null);
      idempotency.current = null;
      if (outcome.tone !== "error") resetForm();
      await loadNotifications();
    } catch (error) {
      const info = describeBroadcastError(error);
      if (!info.keepKey) idempotency.current = null;
      if (info.kind === "duplicate") {
        // Keep the dialog open: the admin must explicitly confirm an intentional repeat.
        setRepeatWarning(`${info.message} Send it again anyway?`);
      } else {
        setConfirmOpen(false);
        setSendResult({ tone: info.kind === "validation" ? "error" : "warning", headline: info.message, details: [] });
        await loadNotifications();
      }
    } finally {
      sendGuard.current.finish();
      setSending(false);
    }
  };

  const applyTemplate = (t: NotificationTemplate) => {
    setTitle(t.title);
    setMessage(t.message);
    setCategory(t.category);
    setActionType(t.action);
    setSelectedTemplate(t.id);
    setFormError(null);
  };

  const checkDelivery = async (n: PushNotification) => {
    setCheckingId(n.id);
    try {
      await api.post(`/admin/push/history/${n.id}/receipts`, {});
      await loadNotifications();
      toast({ tone: "success", title: "Delivery receipts updated", detail: n.title });
    } catch (e) {
      toast({ tone: "error", title: "Could not fetch delivery receipts", detail: apiErrorMessage(e, "Try again in a few minutes.") });
    } finally {
      setCheckingId(null);
    }
  };

  const selectedProduct = productOptions.find((p) => p.id === productId);
  const selectedCollection = collectionOptions.find((c) => c.handle === collectionHandle);
  const destinationLabel =
    actionType === "product"
      ? selectedProduct
        ? `Product: ${selectedProduct.title}`
        : "Product"
      : actionType === "collection"
        ? selectedCollection
          ? `Collection: ${selectedCollection.title}`
          : "Collection"
        : actionType === "external_url"
          ? "External URL"
          : "General / fallback";

  const picker = (
    kind: "product" | "collection",
    rows: Array<{ id: string; title: string; sub: string; image?: string | null; selected: boolean; pick: () => void }>,
    isLoading: boolean,
    more: (() => void) | null
  ) => (
    <div className="overflow-hidden rounded-md border border-line bg-raised">
      <div className="max-h-64 divide-y divide-line-soft overflow-y-auto scrollbar-thin" role="listbox" aria-label={`Choose a ${kind}`}>
        {isLoading && rows.length === 0 ? (
          <div className="flex items-center gap-2 p-3 text-base text-fg-subtle"><Spinner size={14} /> Loading {kind}s…</div>
        ) : rows.length === 0 ? (
          <div className="p-3 text-base text-fg-subtle">No {kind}s match your search.</div>
        ) : (
          rows.map((r) => (
            <button
              key={r.id}
              type="button"
              role="option"
              aria-selected={r.selected}
              onClick={r.pick}
              className={cx(
                "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors",
                r.selected ? "bg-selected shadow-[inset_3px_0_0_var(--color-brand-500)]" : "hover:bg-hover"
              )}
            >
              {r.image ? (
                <img src={r.image} alt="" loading="lazy" className="h-9 w-9 rounded-sm border border-line object-cover" />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-sm bg-sunken text-fg-faint"><Icon name="image" size={15} /></div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-medium text-fg">{r.title}</div>
                <div className="num truncate text-xs text-fg-subtle">{r.sub}</div>
              </div>
              {r.selected ? <Icon name="checkCircle" size={17} className="text-accent" /> : null}
            </button>
          ))
        )}
      </div>
      {more ? (
        <button type="button" onClick={more} className="w-full border-t border-line bg-sunken py-2 text-sm font-medium text-fg-muted hover:text-fg">
          {isLoading ? "Loading…" : `Load more ${kind}s`}
        </button>
      ) : null}
    </div>
  );

  const imageField = (
    <Field label="Image URL" hint="Optional. Filled automatically when you pick a product or collection." htmlFor="push-image">
      <Input id="push-image" type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://…" />
    </Field>
  );

  const titleOver = title.length > 50;
  const hasBrackets = /\[[^\]]+\]/.test(title + message);
  const ready = Boolean(title.trim() && message.trim());

  return (
    <div>
      <PageHeader
        eyebrow="Engagement · Expo push"
        title="Push notifications"
        description="Compose a broadcast for every app device that allows notifications, or test on one customer first."
        actions={<Button icon="refresh" onClick={() => void loadNotifications()}>Refresh history</Button>}
      />

      {sendResult ? (
        <Notice
          className="mb-5"
          tone={sendResult.tone === "success" ? "success" : sendResult.tone === "error" ? "danger" : sendResult.tone === "warning" ? "warning" : "info"}
          title={sendResult.headline}
          action={<Button size="sm" variant="ghost" onClick={() => setSendResult(null)}>Dismiss</Button>}
        >
          {sendResult.details.length ? (
            <ul className="space-y-0.5">
              {sendResult.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </Notice>
      ) : null}

      <BroadcastConfirmDialog
        open={confirmOpen}
        title={title}
        message={message}
        destinationLabel={destinationLabel}
        audienceLabel={getAudienceDescription(targetUsers)}
        preview={preview}
        previewError={previewError}
        loadingPreview={loadingPreview}
        sending={sending}
        repeatWarning={repeatWarning}
        onCancel={() => {
          if (sending) return;
          setConfirmOpen(false);
          setRepeatWarning(null);
        }}
        onConfirm={() => void confirmSend()}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ------------------------------------------------ composer */}
        <Card padded={false} className="relative">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-4 py-4 sm:px-6">
            <div>
              <div className="label-caps text-fg-subtle">New broadcast</div>
              <h2 className="display mt-1 text-xl text-fg">Compose</h2>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-line bg-sunken py-1 pl-2 pr-3 text-sm" title="Devices a broadcast would reach right now (opted-in, deduplicated)">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500 shadow-[0_0_8px_rgb(252_217_19/0.9)]" aria-hidden />
              {reach ? (
                <span className="text-fg-muted">
                  Reaches <span className="num font-semibold text-fg">{fmtNumber(reach.recipients)}</span> devices
                </span>
              ) : reachError ? (
                <span className="text-fg-subtle">Reach unavailable</span>
              ) : (
                <span className="text-fg-subtle">Counting devices…</span>
              )}
            </div>
          </div>

          <div className="divide-y divide-line-soft">
            {/* 1 · content */}
            <section className="px-4 py-5 sm:px-6">
              <StepHeader n={1} title="Message" hint="Every opted-in device receives it, including guests who are not signed in." />
              <div className="mt-4">
                <div className="label-caps mb-2 text-fg-subtle">Start from a template</div>
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => applyTemplate(t)}
                      aria-pressed={selectedTemplate === t.id}
                      className={cx(
                        "h-8 rounded-full border px-3 text-sm font-medium transition-[background-color,border-color,color] duration-150",
                        selectedTemplate === t.id
                          ? "border-transparent bg-inverse text-on-inverse"
                          : "border-line bg-raised text-fg-muted hover:border-line-strong hover:text-fg"
                      )}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <Field label="Title" aside={<Counter value={title.length} max={50} />} htmlFor="push-title" error={titleOver ? "Keep the title to 50 characters." : undefined}>
                  <Input id="push-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short and specific" maxLength={50} aria-invalid={titleOver || undefined} />
                </Field>
                <Field
                  label="Message"
                  aside={<Counter value={message.length} max={200} />}
                  htmlFor="push-message"
                  hint={hasBrackets ? undefined : "Lock screens show about two lines; lead with the benefit."}
                  error={hasBrackets ? "Replace the [bracketed] template text before sending." : undefined}
                >
                  <Textarea id="push-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What should customers know?" maxLength={200} rows={3} aria-invalid={hasBrackets || undefined} />
                </Field>
              </div>
              <InlinePreview title={title} message={message} imageUrl={imageUrl} />
            </section>

            {/* 2 · destination */}
            <section className="px-4 py-5 sm:px-6">
              <StepHeader n={2} title="When tapped, open" hint="Where the app takes the customer." />
              <div className="mt-4">
                <Segmented
                  label="Tap destination"
                  value={actionType}
                  className="w-full sm:w-auto"
                  onChange={(v) => {
                    setActionType(v);
                    setFormError(null);
                  }}
                  options={[
                    { value: "general", label: "Message" },
                    { value: "product", label: "Product" },
                    { value: "collection", label: "Collection" },
                    { value: "external_url", label: "Link" },
                  ]}
                />
              </div>

              <div className="mt-4">
                {actionType === "product" ? (
                  <div className="space-y-3">
                    <Field label="Product" hint="Only published products the app can sell are listed (Storefront catalog)." htmlFor="push-product-search">
                      <SearchInput id="push-product-search" value={productSearch} onChange={setProductSearch} placeholder="Search products by name" />
                    </Field>
                    {picker(
                      "product",
                      productOptions.map((p) => ({
                        id: p.id,
                        title: p.title,
                        sub: p.handle,
                        image: p.image,
                        selected: productId === p.id,
                        pick: () => {
                          setProductId(p.id);
                          setProductSearch(p.title);
                          if (p.image) setImageUrl(p.image);
                        },
                      })),
                      loadingProducts,
                      productPageInfo.hasNextPage ? () => void loadProductOptions({ search: productSearch, after: productPageInfo.endCursor, reset: false }) : null
                    )}
                  </div>
                ) : null}

                {actionType === "collection" ? (
                  <div className="space-y-3">
                    <Field label="Collection" hint="The app opens collections by handle; it is stored when you pick a row." htmlFor="push-collection-search">
                      <SearchInput id="push-collection-search" value={collectionSearch} onChange={setCollectionSearch} placeholder="Search collections by name" />
                    </Field>
                    {picker(
                      "collection",
                      collectionOptions.map((c) => ({
                        id: c.id,
                        title: c.title,
                        sub: c.handle,
                        image: c.image,
                        selected: collectionHandle === c.handle,
                        pick: () => {
                          setCollectionHandle(c.handle);
                          setCollectionSearch(c.title);
                          if (c.image) setImageUrl(c.image);
                        },
                      })),
                      loadingCollections,
                      collectionPageInfo.hasNextPage ? () => void loadCollectionOptions({ search: collectionSearch, after: collectionPageInfo.endCursor, reset: false }) : null
                    )}
                  </div>
                ) : null}

                {actionType === "external_url" ? (
                  <Field label="Link" htmlFor="push-url" hint="Must start with https://">
                    <Input id="push-url" type="url" value={actionUrl} onChange={(e) => setActionUrl(e.target.value)} placeholder="https://faceshine.me/…" />
                  </Field>
                ) : null}

                {actionType === "general" ? (
                  <Field label="Label" hint="Shown with the message in the app. Does not change who receives it." htmlFor="push-category">
                    <Select id="push-category" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                      {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                        <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
              </div>
            </section>

            {/* 3 · details */}
            <section className="px-4 py-5 sm:px-6">
              <StepHeader n={3} title="Details" hint="Optional image, and the label stored with the broadcast." />
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {imageField}
                <Field label="Audience label" hint={`${AUDIENCE_NOT_FILTERED} Choosing "Loyalty Members" still sends to everyone.`} htmlFor="push-audience">
                  <Select id="push-audience" value={targetUsers} onChange={(e) => setTargetUsers(e.target.value as Audience)}>
                    {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((a) => (
                      <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </section>
          </div>

          {/* action bar: sticks to the bottom of the screen while composing on small screens */}
          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[2] rounded-b-lg border-t border-line bg-surface/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:bottom-0">
            {formError ? <Notice tone="danger" className="mb-3">{formError}</Notice> : null}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="hidden text-sm text-fg-subtle sm:block">
                Sends immediately after you confirm the device count. Scheduling is not supported.
              </p>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={resetForm} disabled={sending}>Clear</Button>
                <Button
                  variant="primary"
                  icon="send"
                  className="flex-1 sm:flex-none"
                  onClick={() => void openConfirm()}
                  disabled={!ready || sending || confirmOpen}
                  loading={sending}
                >
                  {sending ? "Sending…" : "Review and send to everyone"}
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* ------------------------------------------------ right rail */}
        <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between px-5 pb-3 pt-4">
              <div>
                <div className="label-caps text-fg-subtle">Live preview</div>
                <div className="mt-0.5 text-sm text-fg-subtle">Approximate lock-screen appearance</div>
              </div>
              <Badge tone={ready ? "brand" : "neutral"} dot>{ready ? "Ready" : "Draft"}</Badge>
            </div>
            <PhonePreview title={title} message={message} imageUrl={imageUrl} />
            <div className="flex items-center gap-2 border-t border-line-soft px-5 py-3 text-sm">
              <Icon name="arrowRight" size={13} className="text-fg-subtle" />
              <span className="text-fg-subtle">On tap</span>
              <span className="min-w-0 truncate font-medium text-fg">{destinationLabel}</span>
            </div>
          </Card>

          <PushTestSend />

          <details className="group rounded-lg border border-line bg-surface shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5 text-base font-medium text-fg [&::-webkit-details-marker]:hidden">
              What the delivery numbers mean
              <Icon name="chevronDown" size={15} className="text-fg-subtle transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <dl className="space-y-3 border-t border-line-soft px-5 py-4 text-sm">
              <div><dt className="font-medium text-fg">Accepted by Expo</dt><dd className="text-fg-muted">The push service took the message, right after sending.</dd></div>
              <div><dt className="font-medium text-fg">To Apple/Google</dt><dd className="text-fg-muted">Apple or Google accepted it for delivery. Use “Check delivery” about 15 minutes after sending.</dd></div>
              <div><dt className="font-medium text-fg">Shown on the phone</dt><dd className="text-fg-muted">Not tracked. A phone can still be off, offline or muted. Opens are not tracked.</dd></div>
            </dl>
          </details>
        </div>
      </div>

      {/* ------------------------------------------------ history */}
      <section className="mt-10">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="label-caps text-fg-subtle">Delivery log</div>
            <h2 className="display mt-1 text-xl text-fg">Broadcast history</h2>
          </div>
          <p className="text-sm text-fg-subtle">Every broadcast is saved, newest first, including partial, failed and interrupted sends.</p>
        </div>
        <TableFrame
          mobile={
            loading ? (
              <MobileSkeleton rows={3} />
            ) : historyError ? (
              <ErrorState compact message={historyError} onRetry={() => void loadNotifications()} />
            ) : notifications.length === 0 ? (
              <EmptyState compact icon="send" title="No broadcasts yet" description="Broadcasts sent from this page appear here with their results." />
            ) : (
              <MobileList label="Broadcast history">
                {notifications.map((n) => {
                  const stages = deliveryStages(n);
                  const status = historyStatus(n);
                  return (
                    <li key={n.id} className="px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-fg">{n.title}</div>
                          <div className="line-clamp-2 text-sm text-fg-subtle">{n.message}</div>
                        </div>
                        <Badge tone={TONE_TO_BADGE[status.tone]} dot live={n.state === "sending"}>{status.label}</Badge>
                      </div>
                      <dl className="mt-2.5 grid grid-cols-2 gap-2 rounded-md bg-sunken/70 px-3 py-2 text-xs">
                        <div><dt className="label-caps text-fg-subtle">Expo</dt><dd className="num mt-0.5 text-fg">{stages.expo}</dd></div>
                        <div><dt className="label-caps text-fg-subtle">Apple/Google</dt><dd className="num mt-0.5 text-fg">{stages.provider}</dd></div>
                      </dl>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="num text-xs text-fg-subtle" title={fmtDateTime(n.sentAt)}>{fmtRelative(n.sentAt)}</span>
                        {n.totalCount != null && n.state !== "sending" ? (
                          <Button size="sm" icon="refresh" loading={checkingId === n.id} onClick={() => void checkDelivery(n)}>
                            Check delivery
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </MobileList>
            )
          }
        >
          <THead>
            <Th>Broadcast</Th>
            <Th>Status</Th>
            <Th title="The push service (Expo) took the message.">Accepted by Expo</Th>
            <Th title="Accepted by Apple (APNs) or Google (FCM) for delivery, from Expo receipts. Not proof the phone displayed it." className="hidden lg:table-cell">To Apple/Google</Th>
            <Th align="right" className="hidden lg:table-cell">Sent</Th>
            <Th align="right"><span className="sr-only">Actions</span></Th>
          </THead>
          <tbody>
            {loading ? (
              <SkeletonRows cols={6} rows={4} />
            ) : historyError ? (
              <TableMessage cols={6}><ErrorState compact message={historyError} onRetry={() => void loadNotifications()} /></TableMessage>
            ) : notifications.length === 0 ? (
              <TableMessage cols={6}>
                <EmptyState
                  compact
                  icon="send"
                  title="No broadcasts yet"
                  description="Broadcasts sent from this page appear here with their results. Broadcasts sent before history was added (before November 7, 2026) are not listed."
                />
              </TableMessage>
            ) : (
              notifications.map((n) => {
                const stages = deliveryStages(n);
                const status = historyStatus(n);
                const errs = describeErrorCodes(n.ticketErrors);
                return (
                  <Tr key={n.id}>
                    <Td className="max-w-[340px] py-3">
                      <div className="truncate font-medium text-fg">{n.title}</div>
                      <div className="truncate text-sm text-fg-subtle">{n.message}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <Badge>{n.category ? (CATEGORY_LABEL[n.category as Category] ?? n.category.replace(/_/g, " ")) : "General"}</Badge>
                        <Badge>{getAudienceDescription(n.audience || "all")}</Badge>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={TONE_TO_BADGE[status.tone]} dot live={n.state === "sending"}>{status.label}</Badge>
                      {n.state === "interrupted" ? (
                        <div className="mt-1 max-w-[220px] whitespace-normal text-xs text-warning-700">Cut off part-way (server restart). It was not resent; send a new broadcast only if needed.</div>
                      ) : null}
                      {n.error ? <div className="mt-1 text-xs text-danger-700">{n.error}</div> : null}
                    </Td>
                    <Td>
                      <span className={cx("whitespace-nowrap text-fg", /\d/.test(stages.expo) ? "num" : "text-fg-subtle")}>{stages.expo}</span>
                      {errs ? <div className="mt-0.5 text-xs text-danger-700">Not accepted: {errs}</div> : null}
                    </Td>
                    <Td className="hidden lg:table-cell">
                      <span className={cx("whitespace-nowrap text-fg", /\d/.test(stages.provider) ? "num" : "text-fg-subtle")}>{stages.provider}</span>
                      {n.receipts?.removedDeadTokens ? <div className="mt-0.5 text-xs text-fg-subtle">Removed {n.receipts.removedDeadTokens} uninstalled</div> : null}
                    </Td>
                    <Td align="right" className="num hidden whitespace-nowrap text-fg-subtle lg:table-cell" title={fmtDateTime(n.sentAt)}>{fmtRelative(n.sentAt)}</Td>
                    <Td align="right">
                      {n.totalCount != null && n.state !== "sending" ? (
                        <Button size="sm" icon="refresh" loading={checkingId === n.id} onClick={() => void checkDelivery(n)}>
                          Check delivery
                        </Button>
                      ) : null}
                    </Td>
                  </Tr>
                );
              })
            )}
          </tbody>
        </TableFrame>
      </section>
    </div>
  );
}

/** Numbered composer step heading. */
function StepHeader({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-inverse text-xs font-semibold text-on-inverse">{n}</span>
      <div className="min-w-0">
        <h3 className="font-display text-md font-semibold tracking-[-0.015em] text-fg">{title}</h3>
        {hint ? <p className="text-sm text-fg-subtle">{hint}</p> : null}
      </div>
    </div>
  );
}

/** Lock-screen mock: the notification is the lit object on a dark, warm wallpaper. */
function PhonePreview({ title, message, imageUrl }: { title: string; message: string; imageUrl: string }) {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
  const date = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  return (
    <div className="px-5 pb-5">
      <div className="relative mx-auto aspect-[9/12] max-w-[260px] sm:max-w-[300px] overflow-hidden rounded-[30px] border-[5px] border-[#1d1a12] bg-[#0d0b07] shadow-[0_24px_50px_-20px_rgb(0_0_0/0.6)]">
        <div className="absolute inset-0 bg-[radial-gradient(70%_55%_at_70%_18%,rgb(252_217_19/0.35),transparent_70%),radial-gradient(60%_50%_at_10%_90%,rgb(200_120_20/0.3),transparent_70%)]" aria-hidden />
        <div className="absolute left-1/2 top-2 h-[18px] w-20 -translate-x-1/2 rounded-full bg-black" aria-hidden />
        <div className="relative pt-10 text-center text-white">
          <div className="text-[11px] font-medium text-white/70">{date}</div>
          <div className="display text-[52px] leading-[1.05] tracking-[-0.04em] text-white/95">{time}</div>
        </div>
        <div className="absolute inset-x-2.5 bottom-6">
          <NotificationCard title={title} message={message} imageUrl={imageUrl} />
        </div>
      </div>
    </div>
  );
}

/** The notification banner itself (fixed light rendering, like iOS/Android banners). */
function NotificationCard({ title, message, imageUrl }: { title: string; message: string; imageUrl: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING.panel}
      className="rounded-[18px] bg-white/85 p-3 shadow-[0_10px_30px_-10px_rgb(0_0_0/0.5)] backdrop-blur-xl"
    >
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-brand-500 font-display text-[11px] font-extrabold tracking-[-0.06em] text-on-brand">fs</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[#5f5b51]">FaceShine</span>
            <span className="text-[10.5px] text-[#736e62]">now</span>
          </div>
          <div className={cx("mt-0.5 truncate text-[13px] font-semibold", title ? "text-[#17150f]" : "text-[#8a8476]")}>{title || "Notification title"}</div>
          <div className={cx("line-clamp-3 text-[12px] leading-snug", message ? "text-[#3f3b31]" : "text-[#8a8476]")}>{message || "Your message appears here."}</div>
        </div>
        {imageUrl ? <img src={imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-[7px] object-cover" /> : null}
      </div>
    </motion.div>
  );
}

/** Below xl the phone mock-up is far from the fields, so the banner is previewed inline. */
function InlinePreview({ title, message, imageUrl }: { title: string; message: string; imageUrl: string }) {
  return (
    <div className="mt-5 xl:hidden">
      <div className="label-caps mb-2 text-fg-subtle">Preview</div>
      <div className="rounded-xl bg-[#0d0b07] bg-[radial-gradient(80%_120%_at_80%_0%,rgb(252_217_19/0.3),transparent_70%)] p-3">
        <NotificationCard title={title} message={message} imageUrl={imageUrl} />
      </div>
    </div>
  );
}
