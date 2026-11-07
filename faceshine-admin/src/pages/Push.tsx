import { useEffect, useState } from "react";
import { api } from "../api/client";
import { motion } from "framer-motion";
import PushTestSend from "../components/PushTestSend";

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
  /** Accepted by Expo (tickets ok) / failed / devices targeted. */
  acceptedCount?: number;
  failedCount?: number;
  totalCount?: number;
  ticketErrors?: Record<string, number>;
  /** Last delivery-receipt check: "delivered" = accepted by Apple/Google. */
  receipts?: {
    checkedAt: string;
    deliveredToProvider: number;
    pending: number;
    errors: Record<string, number>;
    removedDeadTokens: number;
  } | null;
}

function describeErrors(errors?: Record<string, number>) {
  const parts = Object.entries(errors ?? {}).map(([code, n]) => `${code} ${n}`);
  return parts.length ? parts.join(", ") : "";
}

interface NotificationTemplate {
  id: string;
  name: string;
  title: string;
  message: string;
  category: 'promotion' | 'order' | 'loyalty' | 'general' | 'abandoned_cart' | 'back_in_stock' | 'flash_sale' | 'birthday' | 'anniversary' | 'review_request';
  audience: 'all' | 'loyalty' | 'recent' | 'high_value' | 'inactive' | 'new_users';
  icon?: string;
  priority?: 'high' | 'normal' | 'low';
}

type PushActionType = "general" | "product" | "collection" | "external_url";
type ProductOption = { id: string; title: string; handle: string; image?: string | null; status?: string };
type CollectionOption = { id: string; handle: string; title: string; image?: string | null };
type CursorPageInfo = { hasNextPage: boolean; endCursor: string | null };

export default function Push() {
  const [notifications, setNotifications] = useState<PushNotification[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  // New notification form
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetUsers, setTargetUsers] = useState<'all' | 'loyalty' | 'recent' | 'high_value' | 'inactive' | 'new_users'>('all');
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [category, setCategory] = useState<'promotion' | 'order' | 'loyalty' | 'general' | 'abandoned_cart' | 'back_in_stock' | 'flash_sale' | 'birthday' | 'anniversary' | 'review_request'>('general');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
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

  useEffect(() => {
    loadNotifications();
    loadTemplates();
  }, []);

  useEffect(() => {
    if (actionType !== "product") return;
    const timer = setTimeout(() => {
      void loadProductOptions({ search: productSearch, reset: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [actionType, productSearch]);

  useEffect(() => {
    if (actionType !== "collection") return;
    const timer = setTimeout(() => {
      void loadCollectionOptions({ search: collectionSearch, reset: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [actionType, collectionSearch]);

  const loadNotifications = async () => {
    try {
      const response = await api.get("/admin/push/history");
      setNotifications(response.data);
    } catch (error) {
      console.error("Failed to load notifications:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadTemplates = async () => {
    // Comprehensive templates for different scenarios
    setTemplates([
      // PROMOTIONAL TEMPLATES
      {
        id: "flash_sale",
        name: "Flash Sale Alert",
        title: "⚡ Flash Sale - 50% Off Everything!",
        message: "Limited time! Get 50% off all skincare products. Ends in 2 hours!",
        category: "flash_sale",
        audience: "all",
        icon: "⚡",
        priority: "high"
      },
      {
        id: "new_arrival",
        name: "New Product Launch",
        title: "✨ New Arrival: Premium Face Serum",
        message: "Discover our latest anti-aging serum with 24K gold. Limited stock!",
        category: "promotion",
        audience: "loyalty",
        icon: "✨",
        priority: "normal"
      },
      {
        id: "back_in_stock",
        name: "Back in Stock Alert",
        title: "🎉 Your Favorite is Back!",
        message: "The Vitamin C Serum you've been waiting for is now available!",
        category: "back_in_stock",
        audience: "all",
        icon: "🎉",
        priority: "normal"
      },

      // LOYALTY & ENGAGEMENT TEMPLATES
      {
        id: "loyalty_points",
        name: "Loyalty Points Earned",
        title: "🎁 You earned 150 points!",
        message: "Great purchase! You now have 1,250 points. Redeem for rewards!",
        category: "loyalty",
        audience: "loyalty",
        icon: "🎁",
        priority: "normal"
      },
      {
        id: "tier_upgrade",
        name: "Tier Upgrade",
        title: "🌟 Congratulations! You're now Gold Member",
        message: "You've unlocked exclusive perks: free shipping, early access, and more!",
        category: "loyalty",
        audience: "loyalty",
        icon: "🌟",
        priority: "high"
      },
      {
        id: "points_expiring",
        name: "Points Expiring Soon",
        title: "⏰ Your points expire in 7 days",
        message: "Don't lose your hard-earned points! Redeem them now for amazing rewards.",
        category: "loyalty",
        audience: "loyalty",
        icon: "⏰",
        priority: "high"
      },

      // ORDER & SHIPPING TEMPLATES
      {
        id: "order_confirmed",
        name: "Order Confirmation",
        title: "✅ Order Confirmed",
        message: "Thank you! Your order #12345 is being prepared. Track your shipment.",
        category: "order",
        audience: "all",
        icon: "✅",
        priority: "normal"
      },
      {
        id: "order_shipped",
        name: "Order Shipped",
        title: "📦 Your order is on the way!",
        message: "Your FaceShine order has shipped! Expected delivery: Tomorrow",
        category: "order",
        audience: "all",
        icon: "📦",
        priority: "normal"
      },
      {
        id: "order_delivered",
        name: "Order Delivered",
        title: "🎉 Your order has arrived!",
        message: "Your FaceShine products are ready for pickup. Enjoy your new skincare routine!",
        category: "order",
        audience: "all",
        icon: "🎉",
        priority: "normal"
      },

      // CART ABANDONMENT & RECOVERY
      {
        id: "cart_abandoned",
        name: "Cart Abandonment",
        title: "🛒 Don't forget your items!",
        message: "You have 3 items in your cart. Complete your order and get free shipping!",
        category: "abandoned_cart",
        audience: "all",
        icon: "🛒",
        priority: "normal"
      },
      {
        id: "cart_discount",
        name: "Cart Discount Offer",
        title: "💰 Special offer just for you!",
        message: "Complete your order now and get 15% off + free shipping. Limited time!",
        category: "abandoned_cart",
        audience: "all",
        icon: "💰",
        priority: "high"
      },

      // PERSONAL & SPECIAL OCCASIONS
      {
        id: "birthday",
        name: "Birthday Special",
        title: "🎂 Happy Birthday!",
        message: "Celebrate with us! Get 25% off your entire order + a free gift!",
        category: "birthday",
        audience: "loyalty",
        icon: "🎂",
        priority: "high"
      },
      {
        id: "anniversary",
        name: "Anniversary Special",
        title: "💝 Anniversary Celebration",
        message: "Thanks for being with us for 2 years! Enjoy exclusive member benefits.",
        category: "anniversary",
        audience: "loyalty",
        icon: "💝",
        priority: "normal"
      },

      // REVIEW & FEEDBACK
      {
        id: "review_request",
        name: "Review Request",
        title: "⭐ How was your experience?",
        message: "We'd love your feedback! Rate your recent purchase and help others choose.",
        category: "review_request",
        audience: "all",
        icon: "⭐",
        priority: "low"
      },

      // GENERAL ENGAGEMENT
      {
        id: "welcome",
        name: "Welcome Message",
        title: "👋 Welcome to FaceShine!",
        message: "Get started with 100 bonus points. Explore our premium skincare collection!",
        category: "general",
        audience: "new_users",
        icon: "👋",
        priority: "normal"
      },
      {
        id: "seasonal",
        name: "Seasonal Promotion",
        title: "🌸 Spring Skincare Collection",
        message: "Refresh your routine with our new spring collection. Light, hydrating formulas!",
        category: "promotion",
        audience: "all",
        icon: "🌸",
        priority: "normal"
      },
      {
        id: "inactive_user",
        name: "Win Back Campaign",
        title: "💙 We miss you!",
        message: "Come back and discover what's new. Get 20% off your next order!",
        category: "general",
        audience: "inactive",
        icon: "💙",
        priority: "normal"
      }
    ]);
  };

  const loadProductOptions = async (opts?: { search?: string; after?: string | null; reset?: boolean }) => {
    try {
      setLoadingProducts(true);
      const res = await api.get<{
        products?: ProductOption[];
        pageInfo?: CursorPageInfo;
      }>("/admin/products", {
        params: {
          search: opts?.search?.trim() || undefined,
          first: 20,
          after: opts?.after || undefined,
          storefrontOnly: true,
        },
      });
      const incoming = Array.isArray(res.data?.products) ? res.data.products : [];
      setProductOptions((prev) => {
        if (opts?.reset) return incoming;
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const row of incoming) {
          if (!seen.has(row.id)) merged.push(row);
        }
        return merged;
      });
      setProductPageInfo({
        hasNextPage: Boolean(res.data?.pageInfo?.hasNextPage),
        endCursor: res.data?.pageInfo?.endCursor ?? null,
      });
    } catch (error) {
      console.error("Failed to load product options:", error);
      if (opts?.reset) setProductOptions([]);
      setProductPageInfo({ hasNextPage: false, endCursor: null });
    } finally {
      setLoadingProducts(false);
    }
  };

  const loadCollectionOptions = async (opts?: { search?: string; after?: string | null; reset?: boolean }) => {
    try {
      setLoadingCollections(true);
      console.log("[Push][collection] search value", opts?.search ?? "");
      const res = await api.get<{
        collections?: CollectionOption[];
        pageInfo?: CursorPageInfo;
      }>("/admin/collections", {
        params: {
          search: opts?.search?.trim() || undefined,
          first: 20,
          after: opts?.after || undefined,
        },
      });
      console.log("[Push][collection] API response", res.data);
      const incoming = Array.isArray(res.data?.collections) ? res.data.collections : [];
      console.log("[Push][collection] collections count", incoming.length);
      setCollectionOptions((prev) => {
        if (opts?.reset) return incoming;
        const seen = new Set(prev.map((c) => c.id));
        const merged = [...prev];
        for (const row of incoming) {
          if (!seen.has(row.id)) merged.push(row);
        }
        return merged;
      });
      setCollectionPageInfo({
        hasNextPage: Boolean(res.data?.pageInfo?.hasNextPage),
        endCursor: res.data?.pageInfo?.endCursor ?? null,
      });
    } catch (error) {
      console.error("Failed to load collection options:", error);
      if (opts?.reset) setCollectionOptions([]);
      setCollectionPageInfo({ hasNextPage: false, endCursor: null });
    } finally {
      setLoadingCollections(false);
    }
  };

  const sendNotification = async () => {
    if (!title || !message) {
      alert("Please fill in title and message");
      return;
    }

    if (actionType === "product" && !productId.trim()) {
      alert("Please provide productId or productGid");
      return;
    }

    if (actionType === "collection" && !collectionHandle.trim()) {
      alert("Please provide collection handle");
      return;
    }

    if (actionType === "external_url" && !actionUrl.trim()) {
      alert("Please provide action URL");
      return;
    }

    try {
      let data: Record<string, unknown>;
      if (actionType === "product") {
        const selected = productOptions.find((p) => p.id === productId);
        const selectedId = selected?.id?.trim() || productId.trim();
        if (!selectedId.startsWith("gid://shopify/Product/")) {
          alert("Selected product ID is invalid. Please re-select a product from the list.");
          return;
        }
        data = {
          destination: "product",
          productId: selectedId,
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
        };
      } else if (actionType === "collection") {
        data = {
          destination: "collection",
          collectionHandle: collectionHandle.trim(),
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
        };
      } else if (actionType === "external_url") {
        data = {
          actionUrl: actionUrl.trim(),
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
        };
      } else {
        data = {
          category,
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
        };
      }

      if (actionType === "product") {
        console.log("[Push][product] validated payload", data);
      }

      const sendRes = await api.post<{
        sent?: number;
        failed?: number;
        total?: number;
        ticketErrors?: Record<string, number>;
        message?: string;
      }>("/admin/push/broadcast", {
        title,
        body: message,
        data,
      });
      const outcome = sendRes.data ?? {};

      // Reset form
      setTitle("");
      setMessage("");
      setTargetUsers('all');
      setCategory('general');
      setPriority('normal');
      setActionType('general');
      setImageUrl("");
      setActionUrl("");
      setProductId("");
      setCollectionHandle("");
      setSelectedTemplate("");

      await loadNotifications();

      // Expo accepting a message is not delivery: receipts (History, after ~15 min) show what Apple/Google accepted.
      const errs = describeErrors(outcome.ticketErrors);
      alert(
        outcome.total
          ? `Accepted by Expo for ${outcome.sent ?? 0} of ${outcome.total} devices.` +
              (outcome.failed ? ` Failed: ${outcome.failed}${errs ? ` (${errs})` : ""}.` : "") +
              " Use \"Check delivery\" in the history below after about 15 minutes."
          : outcome.message || "No devices are registered."
      );
    } catch (error) {
      console.error("Failed to send notification:", error);
      const backendError = (error as any)?.response?.data;
      console.error("Push backend error response:", backendError);
      alert(
        backendError?.error
          ? `Failed to send notification: ${backendError.error}`
          : "Failed to send notification"
      );
    }
  };

  const useTemplate = (template: NotificationTemplate) => {
    setTitle(template.title);
    setMessage(template.message);
    setCategory(template.category);
    setTargetUsers(template.audience);
    setPriority(template.priority || 'normal');
    setSelectedTemplate(template.id);
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'promotion': return 'bg-orange-100 text-orange-800';
      case 'loyalty': return 'bg-purple-100 text-purple-800';
      case 'order': return 'bg-blue-100 text-blue-800';
      case 'abandoned_cart': return 'bg-red-100 text-red-800';
      case 'back_in_stock': return 'bg-green-100 text-green-800';
      case 'flash_sale': return 'bg-yellow-100 text-yellow-800';
      case 'birthday': return 'bg-pink-100 text-pink-800';
      case 'anniversary': return 'bg-indigo-100 text-indigo-800';
      case 'review_request': return 'bg-amber-100 text-amber-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-800';
      case 'normal': return 'bg-blue-100 text-blue-800';
      case 'low': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getAudienceDescription = (audience: string) => {
    switch (audience) {
      case 'all': return 'All Users';
      case 'loyalty': return 'Loyalty Members';
      case 'recent': return 'Recent Customers';
      case 'high_value': return 'High Value Customers';
      case 'inactive': return 'Inactive Users';
      case 'new_users': return 'New Users';
      default: return 'All Users';
    }
  };

  const selectedProduct = productOptions.find((p) => p.id === productId);
  const selectedCollection = collectionOptions.find((c) => c.handle === collectionHandle);

  const filteredProducts = productOptions;
  const filteredCollections = collectionOptions;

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Push Notifications Dashboard</h1>
          <p className="text-sm text-gray-600 mt-1">
            Send push notifications to mobile app users. This is an app-specific feature for engaging users.
          </p>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-950">
        <p className="font-medium text-amber-900 mb-1">Analytics and history</p>
        <p className="text-amber-900/90">
          Open and delivery rates are not tracked in the admin yet. Each broadcast returns{" "}
          <code className="text-xs bg-white/80 px-1 rounded border border-amber-200">sent</code> and{" "}
          <code className="text-xs bg-white/80 px-1 rounded border border-amber-200">failed</code> in the API response.
          Campaign history requires a future backend store; the table below stays empty until then.
        </p>
      </div>

      {/* Single-customer test send (never broadcasts) */}
      <PushTestSend />

      {/* Enhanced Send New Notification */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-900">Create New Campaign</h3>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(priority)}`}>
              {priority.toUpperCase()} Priority
            </span>
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(category)}`}>
              {category.replace('_', ' ').toUpperCase()}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Notification title"
                  maxLength={50}
                />
                <p className="text-xs text-gray-500 mt-1">{title.length}/50 characters</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="general">General</option>
                  <option value="promotion">Promotion</option>
                  <option value="loyalty">Loyalty</option>
                  <option value="order">Order Update</option>
                  <option value="abandoned_cart">Cart Abandonment</option>
                  <option value="back_in_stock">Back in Stock</option>
                  <option value="flash_sale">Flash Sale</option>
                  <option value="birthday">Birthday</option>
                  <option value="anniversary">Anniversary</option>
                  <option value="review_request">Review Request</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Push action type</label>
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value as PushActionType)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="general">General / fallback</option>
                <option value="product">Product</option>
                <option value="collection">Collection</option>
                <option value="external_url">External URL</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Message *</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-24"
                placeholder="Notification message"
                maxLength={200}
              />
              <p className="text-xs text-gray-500 mt-1">{message.length}/200 characters</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Audience tag (metadata)</label>
                <select
                  value={targetUsers}
                  onChange={(e) => setTargetUsers(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Users</option>
                  <option value="loyalty">Loyalty Members</option>
                  <option value="recent">Recent Customers</option>
                  <option value="high_value">High Value Customers</option>
                  <option value="inactive">Inactive Users</option>
                  <option value="new_users">New Users</option>
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Broadcasts go to every opted-in device. This value is only attached to the push payload for the app; it does not filter recipients yet.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            {actionType === "product" ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-950">
                  <p className="font-medium text-blue-900">Mobile app catalog</p>
                  <p className="text-blue-900/90 mt-0.5">
                    Only published products available to the mobile app can be used for push notifications.
                    Draft, archived, or not-for-sale items are not listed here.
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Select product *</label>
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Search product by name"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Products are loaded from the Storefront API (same source as the app). The selected item&apos;s
                    Shopify product GID is stored automatically when you pick a row.
                  </p>
                </div>

                <div className="border border-gray-200 rounded-lg divide-y max-h-64 overflow-y-auto bg-white">
                  {loadingProducts ? (
                    <div className="p-3 text-sm text-gray-500">Loading products...</div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="p-3 text-sm text-gray-500">No products match your search.</div>
                  ) : (
                    filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setProductId(p.id);
                          setProductSearch(p.title);
                          if (p.image) setImageUrl(p.image);
                        }}
                        className={`w-full text-left p-3 hover:bg-gray-50 transition-colors ${productId === p.id ? "bg-blue-50" : ""}`}
                      >
                        <div className="flex items-center gap-3">
                          {p.image ? (
                            <img src={p.image} alt={p.title} className="w-10 h-10 rounded object-cover border border-gray-200" />
                          ) : (
                            <div className="w-10 h-10 rounded bg-gray-100 border border-gray-200" />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">{p.title}</div>
                            <div className="text-xs text-gray-500 truncate mt-0.5">{p.handle}</div>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
                {productPageInfo.hasNextPage ? (
                  <button
                    type="button"
                    onClick={() =>
                      void loadProductOptions({
                        search: productSearch,
                        after: productPageInfo.endCursor,
                        reset: false,
                      })
                    }
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium self-start"
                  >
                    Load more products
                  </button>
                ) : null}

                {selectedProduct ? (
                  <div className="flex items-center justify-between gap-3 text-xs text-gray-600">
                    <div>
                      Selected product: <span className="font-medium text-gray-900">{selectedProduct.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProductId("");
                        setProductSearch("");
                      }}
                      className="text-blue-600 hover:text-blue-700 font-medium"
                    >
                      Clear selected product
                    </button>
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Image URL (Optional)</label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://example.com/image.jpg"
                  />
                </div>
              </div>
            ) : null}

            {actionType === "collection" ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Select collection *</label>
                  <input
                    type="text"
                    value={collectionSearch}
                    onChange={(e) => setCollectionSearch(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Search collection by name"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Collection push requires Shopify collection handle, not title (stored automatically after selection).
                  </p>
                </div>

                <div className="border border-gray-200 rounded-lg divide-y max-h-64 overflow-y-auto bg-white">
                  {loadingCollections ? (
                    <div className="p-3 text-sm text-gray-500">Loading collections...</div>
                  ) : filteredCollections.length === 0 ? (
                    <div className="p-3 text-sm text-gray-500">No collections found</div>
                  ) : (
                    filteredCollections.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCollectionHandle(c.handle);
                          setCollectionSearch(c.title);
                          if (c.image) setImageUrl(c.image);
                        }}
                        className={`w-full text-left p-3 hover:bg-gray-50 transition-colors ${collectionHandle === c.handle ? "bg-blue-50" : ""}`}
                      >
                        <div className="flex items-center gap-3">
                          {c.image ? (
                            <img src={c.image} alt={c.title} className="w-10 h-10 rounded object-cover border border-gray-200" />
                          ) : (
                            <div className="w-10 h-10 rounded bg-gray-100 border border-gray-200" />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">{c.title}</div>
                            <div className="text-xs text-gray-500 mt-1">Handle: {c.handle}</div>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
                {collectionPageInfo.hasNextPage ? (
                  <button
                    type="button"
                    onClick={() =>
                      void loadCollectionOptions({
                        search: collectionSearch,
                        after: collectionPageInfo.endCursor,
                        reset: false,
                      })
                    }
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium self-start"
                  >
                    Load more collections
                  </button>
                ) : null}

                {selectedCollection ? (
                  <div className="flex items-center justify-between gap-3 text-xs text-gray-600">
                    <div>
                      Selected collection: <span className="font-medium text-gray-900">{selectedCollection.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCollectionHandle("");
                        setCollectionSearch("");
                      }}
                      className="text-blue-600 hover:text-blue-700 font-medium"
                    >
                      Clear selected collection
                    </button>
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Image URL (Optional)</label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://example.com/image.jpg"
                  />
                </div>
              </div>
            ) : null}

            {actionType === "external_url" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Action URL *</label>
                  <input
                    type="url"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://example.com/deep-link"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Image URL (Optional)</label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://example.com/image.jpg"
                  />
                </div>
              </div>
            ) : null}

            {actionType === "general" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Image URL (Optional)</label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://example.com/image.jpg"
                  />
                </div>
              </div>
            ) : null}

            <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
              Scheduled sends are not supported; use <span className="font-medium text-gray-800">Send now</span> only.
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-sm font-medium text-gray-900 mb-3">Notification preview</p>
              <div className="flex items-start gap-3">
                {imageUrl ? (
                  <img src={imageUrl} alt="preview" className="w-14 h-14 rounded object-cover border border-gray-200" />
                ) : (
                  <div className="w-14 h-14 rounded bg-gray-100 border border-gray-200" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-gray-900 truncate">
                    {title || "Notification title"}
                  </div>
                  <div className="text-sm text-gray-600 mt-1">
                    {message || "Notification message preview"}
                  </div>
                  <div className="text-xs text-gray-500 mt-2">
                    Destination: {destinationLabel}
                  </div>
                  {actionType === "product" && selectedProduct ? (
                    <div className="text-xs text-gray-500 mt-1">
                      Selected product: {selectedProduct.title}
                    </div>
                  ) : null}
                  {actionType === "collection" && selectedCollection ? (
                    <div className="text-xs text-gray-500 mt-1">
                      Selected collection: {selectedCollection.title}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={sendNotification}
                disabled={!title || !message}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 px-6 py-2 rounded-lg text-sm font-medium text-white transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
                Send Now
              </button>
            </div>
          </div>

          {/* Enhanced Templates */}
          <div>
            <h4 className="text-sm font-medium text-gray-900 mb-3">Quick Templates</h4>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {templates.map((template) => (
                <motion.div
                  key={template.id}
                  className={`p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors ${selectedTemplate === template.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                    }`}
                  onClick={() => useTemplate(template)}
                  whileHover={{ scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{template.icon}</span>
                      <div className="font-medium text-gray-900 text-sm">{template.name}</div>
                    </div>
                    <div className="flex gap-1">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(template.category)}`}>
                        {template.category.replace('_', ' ')}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(template.priority || 'normal')}`}>
                        {template.priority || 'normal'}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-gray-600 mb-1">{template.title}</div>
                  <div className="text-xs text-gray-500">{template.message}</div>
                  <div className="text-xs text-gray-400 mt-1">Audience: {getAudienceDescription(template.audience)}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Notification History */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <h3 className="text-lg font-semibold text-gray-900">Campaign history</h3>
          <p className="text-xs text-gray-500 mt-1">Not persisted yet — API returns an empty list.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Campaign</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Audience</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sent</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" title="Accepted by Apple (APNs) or Google (FCM) for delivery, from Expo receipts. Not proof the phone displayed it.">To Apple/Google</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Opened</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Open Rate</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {notifications.map((notification) => (
                <motion.tr
                  key={notification.id}
                  className="hover:bg-gray-50 transition-colors"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{notification.title}</div>
                      <div className="text-sm text-gray-500">{notification.message}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(notification.category || 'general')}`}>
                      {notification.category?.replace('_', ' ') || 'General'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {getAudienceDescription(notification.audience || 'all')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(notification.sentAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {notification.receipts
                      ? `${notification.receipts.deliveredToProvider}/${notification.totalCount ?? "?"}`
                      : 'Not checked'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {notification.opened || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {notification.delivered && notification.opened
                      ? `${((notification.opened / notification.delivered) * 100).toFixed(1)}%`
                      : 'N/A'
                    }
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded-full text-sm font-medium ${notification.success
                      ? 'bg-green-100 text-green-800'
                      : 'bg-amber-100 text-amber-800'
                      }`}>
                      {notification.totalCount != null
                        ? `Accepted ${notification.acceptedCount ?? 0}/${notification.totalCount}`
                        : notification.success ? 'Sent' : 'Failed'}
                    </span>
                    {notification.receipts ? (
                      <div className="text-xs text-gray-600 mt-1">
                        Delivered to Apple/Google: {notification.receipts.deliveredToProvider}
                        {notification.receipts.pending ? `, pending ${notification.receipts.pending}` : ""}
                        {describeErrors(notification.receipts.errors) ? `, failed: ${describeErrors(notification.receipts.errors)}` : ""}
                        {notification.receipts.removedDeadTokens ? `, removed ${notification.receipts.removedDeadTokens} uninstalled` : ""}
                      </div>
                    ) : null}
                    {notification.totalCount != null && (
                      <button
                        type="button"
                        className="mt-1 text-xs text-blue-700 underline"
                        onClick={async () => {
                          try {
                            await api.post(`/admin/push/history/${notification.id}/receipts`, {});
                            await loadNotifications();
                          } catch {
                            alert("Could not fetch delivery receipts. Try again in a few minutes.");
                          }
                        }}
                      >
                        Check delivery
                      </button>
                    )}
                    {notification.error && (
                      <div className="text-xs text-red-600 mt-1">{notification.error}</div>
                    )}
                  </td>
                </motion.tr>
              ))}
              {notifications.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                      </svg>
                      <div className="text-lg font-medium text-gray-900">No saved campaigns</div>
                      <div className="text-sm text-gray-500 max-w-md mx-auto">
                        History is not stored on the server yet. Send a broadcast above; use the response{" "}
                        <code className="text-xs bg-gray-100 px-1 rounded">sent</code> /{" "}
                        <code className="text-xs bg-gray-100 px-1 rounded">failed</code> counts for that run.
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {loading && (
        <div className="text-center py-8 text-gray-500">
          <div className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Loading campaigns...
          </div>
        </div>
      )}
    </div>
  );
}