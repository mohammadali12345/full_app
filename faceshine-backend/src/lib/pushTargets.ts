type TokenRow = {
  expoToken: string;
};

/**
 * Tokens a broadcast should go to: every registered device once.
 * Guests and customers with several phones (even on the same platform) are all included.
 * Opt-out and deleted accounts are filtered in the database query; dead tokens are pruned
 * when Expo answers DeviceNotRegistered.
 */
export function selectBroadcastTokens<T extends TokenRow>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const t of rows) {
    const token = t.expoToken?.trim();
    if (!token || seen.has(token)) continue;
    seen.add(token);
    out.push(t);
  }
  return out;
}
