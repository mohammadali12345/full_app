export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  /** @deprecated Prefer shopifyCustomer from API; kept for older stored sessions */
  shopifyCustomerId?: string;
  shopifyCustomer?: string | null;
  role?: string;
  /** Server preference for marketing/admin pushes; when false, app skips device registration. */
  pushNotificationsEnabled?: boolean;
};

export type Tokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
};

export type Session = {
  user: AuthUser | null;
  tokens: Tokens | null;
};
