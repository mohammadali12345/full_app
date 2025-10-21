export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  shopifyCustomerId: string;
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
