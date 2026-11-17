import { useEffect, useRef, useState } from "react";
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
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Notice, PageHeader, Segmented, Select, Spinner, Textarea } from "../ui/primitives";
import { cx } from "../ui/cx";
import { SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { useToast } from "../ui/toastContext";
import { fmtDateTime, fmtRelative } from "../ui/format";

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

  useEffect(() => {
    void loadNotifications();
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
    <div className="overflow-hidden rounded-md border border-ink-200">
      <div className="max-h-60 divide-y divide-ink-100 overflow-y-auto scrollbar-thin" role="listbox" aria-label={`Choose a ${kind}`}>
        {isLoading && rows.length === 0 ? (
          <div className="flex items-center gap-2 p-3 text-[13px] text-ink-500"><Spinner size={14} /> Loading {kind}s…</div>
        ) : rows.length === 0 ? (
          <div className="p-3 text-[13px] text-ink-500">No {kind}s match your search.</div>
        ) : (
          rows.map((r) => (
            <button
              key={r.id}
              type="button"
              role="option"
              aria-selected={r.selected}
              onClick={r.pick}
              className={cx("flex w-full items-center gap-3 px-3 py-2 text-left transition-colors", r.selected ? "bg-brand-50" : "hover:bg-ink-50")}
            >
              {r.image ? (
                <img src={r.image} alt="" loading="lazy" className="h-9 w-9 rounded-[6px] border border-ink-150 object-cover" />
              ) : (
                <div className="h-9 w-9 rounded-[6px] bg-ink-100" />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-ink-900">{r.title}</div>
                <div className="truncate font-mono text-[11.5px] text-ink-500">{r.sub}</div>
              </div>
              {r.selected ? <Icon name="checkCircle" size={17} className="text-ink-900" /> : null}
            </button>
          ))
        )}
      </div>
      {more ? (
        <button type="button" onClick={more} className="w-full border-t border-ink-150 bg-ink-50 py-2 text-[12.5px] font-medium text-ink-700 hover:text-ink-950">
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

  return (
    <div>
      <PageHeader
        title="Push notifications"
        description="Broadcast to every app device that allows notifications, or test on a single customer first."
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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title="New broadcast" description="Every opted-in device receives it, including guests who are not signed in." />

          <div className="mt-5 space-y-5">
            <div>
              <div className="mb-2 text-[12.5px] font-medium text-ink-600">Start from a template</div>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTemplate(t)}
                    className={cx(
                      "rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors",
                      selectedTemplate === t.id ? "border-ink-900 bg-ink-900 text-white" : "border-ink-200 bg-surface text-ink-700 hover:border-ink-300 hover:bg-ink-50"
                    )}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            <Field label="Title" aside={`${title.length}/50`} htmlFor="push-title">
              <Input id="push-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short and specific" maxLength={50} />
            </Field>
            <Field label="Message" aside={`${message.length}/200`} htmlFor="push-message">
              <Textarea id="push-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What should customers know?" maxLength={200} rows={3} />
            </Field>

            <div>
              <div className="mb-1.5 text-[13px] font-medium text-ink-800">When tapped, open</div>
              <Segmented
                label="Tap destination"
                value={actionType}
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

            {actionType === "product" ? (
              <div className="space-y-3">
                <Field label="Product" hint="Only published products that the app can sell are listed (Storefront catalog)." htmlFor="push-product-search">
                  <Input id="push-product-search" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search products by name" />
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
                {imageField}
              </div>
            ) : null}

            {actionType === "collection" ? (
              <div className="space-y-3">
                <Field label="Collection" hint="The app opens collections by handle; it is stored when you pick a row." htmlFor="push-collection-search">
                  <Input id="push-collection-search" value={collectionSearch} onChange={(e) => setCollectionSearch(e.target.value)} placeholder="Search collections by name" />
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
                {imageField}
              </div>
            ) : null}

            {actionType === "external_url" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Link" htmlFor="push-url">
                  <Input id="push-url" type="url" value={actionUrl} onChange={(e) => setActionUrl(e.target.value)} placeholder="https://faceshine.me/…" />
                </Field>
                {imageField}
              </div>
            ) : null}

            {actionType === "general" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Label" hint="Shown with the message in the app. Does not change who receives it." htmlFor="push-category">
                  <Select id="push-category" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                    {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                      <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                    ))}
                  </Select>
                </Field>
                {imageField}
              </div>
            ) : null}

            <Field label="Audience label" hint={`${AUDIENCE_NOT_FILTERED} Choosing "Loyalty Members" still sends to everyone.`} htmlFor="push-audience">
              <Select id="push-audience" value={targetUsers} onChange={(e) => setTargetUsers(e.target.value as Audience)}>
                {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((a) => (
                  <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>
                ))}
              </Select>
            </Field>

            {formError ? <Notice tone="danger">{formError}</Notice> : null}

            <div className="flex flex-col gap-3 border-t border-ink-150 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12.5px] text-ink-500">Sends immediately after you confirm. Scheduling is not supported.</p>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={resetForm} disabled={sending}>Clear</Button>
                <Button
                  variant="primary"
                  icon="send"
                  onClick={() => void openConfirm()}
                  disabled={!title.trim() || !message.trim() || sending || confirmOpen}
                  loading={sending}
                >
                  {sending ? "Sending…" : "Review and send to everyone"}
                </Button>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Preview" description="Approximate lock-screen appearance" />
            <div className="mt-4 rounded-[22px] bg-gradient-to-b from-ink-800 to-ink-950 p-3.5">
              <div className="mb-3 text-center text-[11px] font-medium text-white/60">Notification</div>
              <div className="rounded-[14px] bg-white/90 p-3 shadow-pop backdrop-blur">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-brand-500 text-[10px] font-black tracking-[-0.06em] text-ink-950">fs</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] font-medium uppercase tracking-wide text-ink-500">FaceShine</span>
                      <span className="text-[11px] text-ink-400">now</span>
                    </div>
                    <div className="mt-0.5 truncate text-[13px] font-semibold text-ink-950">{title || "Notification title"}</div>
                    <div className="line-clamp-3 text-[12.5px] leading-snug text-ink-700">{message || "Your message appears here."}</div>
                  </div>
                  {imageUrl ? <img src={imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-[6px] object-cover" /> : null}
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[12.5px] text-ink-500">
              <Icon name="arrowRight" size={13} /> On tap: <span className="font-medium text-ink-800">{destinationLabel}</span>
            </div>
          </Card>

          <PushTestSend />

          <Card className="bg-ink-50/60">
            <CardHeader title="What the numbers mean" />
            <dl className="mt-3 space-y-2.5 text-[12.5px]">
              <div><dt className="font-medium text-ink-900">Accepted by Expo</dt><dd className="text-ink-600">The push service took the message, right after sending.</dd></div>
              <div><dt className="font-medium text-ink-900">To Apple/Google</dt><dd className="text-ink-600">Apple or Google accepted it for delivery. Use “Check delivery” about 15 minutes after sending.</dd></div>
              <div><dt className="font-medium text-ink-900">Shown on the phone</dt><dd className="text-ink-600">Not tracked. A phone can still be off, offline or muted. Opens are not tracked.</dd></div>
            </dl>
          </Card>
        </div>
      </div>

      <div className="mt-8">
        <div className="mb-3">
          <h2 className="text-[15px] font-semibold text-ink-900">Broadcast history</h2>
          <p className="text-[12.5px] text-ink-500">Every broadcast is saved, newest first — including partial, failed and interrupted sends.</p>
        </div>
        <TableFrame>
          <THead>
            <Th>Broadcast</Th>
            <Th>Status</Th>
            <Th title="The push service (Expo) took the message.">Accepted by Expo</Th>
            <Th title="Accepted by Apple (APNs) or Google (FCM) for delivery, from Expo receipts. Not proof the phone displayed it." className="hidden md:table-cell">To Apple/Google</Th>
            <Th className="hidden lg:table-cell">Sent</Th>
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
                    <Td className="max-w-[320px]">
                      <div className="truncate font-medium text-ink-900">{n.title}</div>
                      <div className="truncate text-[12.5px] text-ink-500">{n.message}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Badge>{n.category ? (CATEGORY_LABEL[n.category as Category] ?? n.category.replace(/_/g, " ")) : "General"}</Badge>
                        <Badge>{getAudienceDescription(n.audience || "all")}</Badge>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={TONE_TO_BADGE[status.tone]} dot>{status.label}</Badge>
                      {n.state === "interrupted" ? (
                        <div className="mt-1 max-w-[220px] whitespace-normal text-[12px] text-warning-700">Cut off part-way (server restart). It was not resent; send a new broadcast only if needed.</div>
                      ) : null}
                      {n.error ? <div className="mt-1 text-[12px] text-danger-700">{n.error}</div> : null}
                    </Td>
                    <Td className="text-[13px]">
                      <span className="tabular">{stages.expo}</span>
                      {errs ? <div className="mt-0.5 text-[12px] text-danger-700">Not accepted: {errs}</div> : null}
                    </Td>
                    <Td className="hidden text-[13px] md:table-cell">
                      <span className="tabular">{stages.provider}</span>
                      {n.receipts?.removedDeadTokens ? <div className="mt-0.5 text-[12px] text-ink-500">Removed {n.receipts.removedDeadTokens} uninstalled</div> : null}
                    </Td>
                    <Td className="hidden whitespace-nowrap text-ink-500 lg:table-cell" title={fmtDateTime(n.sentAt)}>{fmtRelative(n.sentAt)}</Td>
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
      </div>
    </div>
  );
}
