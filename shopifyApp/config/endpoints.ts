export const endpoints = {
  auth: {
    login: "/auth/login",
    signup: "/auth/signup",
    logout: "/auth/logout",
    forgotPassword: "/auth/forgot-password",
  },
  loyalty: {
    balance: "/loyalty/balance",
    ledger: "/loyalty/ledger",
    earn: "/loyalty/earn", // dev only
    burn: "/loyalty/burn", // dev only
  },
  push: {
    register: "/devices/register",
    unregister: "/devices/unregister",
  },
  users: {
    me: "/users/me",
    notifications: "/users/me/notifications",
  },
  account: {
    delete: "/api/delete-account",
  },
  products: {
    list: "/products",
    search: (query: string) => `/products/search/${encodeURIComponent(query)}`,
    byId: (id: string) => `/products/${id}`,
  },
  orders: {
    create: "/orders/create",
    myOrders: "/orders/my-orders",
    byId: (id: string) => `/orders/${id}`,
  },
  wishlist: {
    list: "/wishlist",
    add: "/wishlist/add",
    /** POST JSON `{ productGid }` — avoids path encoding issues with Shopify GIDs */
    remove: "/wishlist/remove",
    check: (productGid: string) => `/wishlist/check/${encodeURIComponent(productGid)}`,
    sync: "/wishlist/sync",
  },
  shopify: {
    products: "/shopify/products",
    productById: (id: string) => `/shopify/products/${id}`,
    productRecommendations: (id: string) => `/shopify/products/${id}/recommendations`,
    banners: "/shopify/banners",
    categories: "/shopify/categories",
    allCollectionProducts: "/shopify/collections/all/products",
    productsByCategory: (id: string) => `/shopify/categories/${id}/products`,
    productsByHandle: (handle: string) => `/shopify/collections/${handle}/products`,
    productsWithFilters: (handle: string) => `/shopify/collections/${handle}/filters`,
    checkout: "/shopify/checkout",
    cartSummary: "/shopify/cart/summary",
    search: (query: string) => `/shopify/search?q=${encodeURIComponent(query)}`,
  },
};


