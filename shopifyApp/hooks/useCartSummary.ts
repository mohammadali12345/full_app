import { useEffect, useRef, useState } from 'react';
import { fetchCartSummary } from '@/api/shopify';
import { logger } from '@/utils/logger';
import { summaryItems, summaryKey, type CartSummary } from '@/utils/cartPricing';

type BagLine = { variantId: string; quantity: number; price?: string };

/**
 * Shopify-calculated bag totals. Refreshes (debounced) when lines, quantities or the discount code change;
 * the latest request wins. On failure `summary` is null and the screen falls back to an estimate.
 */
export function useCartSummary(cart: BagLine[], discountCode: string | null) {
  const [summary, setSummary] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const key = summaryKey(cart, discountCode);

  useEffect(() => {
    const items = summaryItems(cart);
    if (!items.length) {
      setSummary(null);
      setFailed(false);
      setLoading(false);
      return;
    }
    const mine = ++seq.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const s = await fetchCartSummary(items, discountCode);
        if (mine !== seq.current) return;
        setSummary(s);
        setFailed(false);
      } catch (err) {
        if (mine !== seq.current) return;
        logger.warn('[cart] Shopify summary unavailable', err);
        setSummary(null);
        setFailed(true);
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(timer);
    // `key` captures every input that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { summary, loading, failed };
}
