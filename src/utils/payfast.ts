import type { LicenseTier } from '../types/index.ts';

export const USD_TO_ZAR_RATE = 18.0;

export const PROMO_CODES: Record<string, number> = {
  STUDIO15: 0.15,
  CREATOR20: 0.2,
};

export const AUTHORITATIVE_CATALOG_PRICES: Record<string, { title: string; baseUsd: number }> = {
  'prod-editorial-systems-ebook': {
    title: 'Editorial Systems & Digital Publishing',
    baseUsd: 48,
  },
  'prod-creator-workspace-os': {
    title: 'Digital Media Studio OS Template',
    baseUsd: 79,
  },
  'prod-architectural-pdf-playbook': {
    title: 'Minimalist Brand & PDF Playbook',
    baseUsd: 36,
  },
  'prod-swiss-typography-kit': {
    title: 'Swiss Grid Typography Specimen Pack',
    baseUsd: 54,
  },
  'prod-creator-monetization-guide': {
    title: 'Direct Reader Revenue Playbook',
    baseUsd: 42,
  },
  'prod-complete-studio-archive': {
    title: 'Complete Jason Digital Media Archive',
    baseUsd: 165,
  },
};

export interface CheckoutLineInput {
  id: string;
  title?: string;
  quantity: number;
  licenseTier: LicenseTier;
  fallbackPrice?: number;
}

export interface OrderSummaryResult {
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  totalZar: number;
  appliedPromo: string | null;
  itemTitles: string[];
  itemSummary: string;
}

export function computeLicensePrice(basePrice: number, licenseTier: LicenseTier): number {
  const cleanBase = Math.max(0, Math.round(basePrice * 100) / 100);
  if (licenseTier === 'commercial') {
    return Math.round(cleanBase * 2.2 * 100) / 100;
  }
  return cleanBase;
}

export function formatZar(amountZar: number): string {
  return `R ${amountZar.toFixed(2)} ZAR`;
}

export function calculateOrderSummary(params: {
  items: CheckoutLineInput[];
  promoCode?: string;
}): OrderSummaryResult {
  let subtotalUsd = 0;
  const itemTitles: string[] = [];

  for (const item of params.items) {
    const qty = Math.max(1, Math.min(50, Math.floor(item.quantity)));
    const catalogEntry = AUTHORITATIVE_CATALOG_PRICES[item.id];
    const baseUsd = catalogEntry
      ? catalogEntry.baseUsd
      : typeof item.fallbackPrice === 'number' && Number.isFinite(item.fallbackPrice) && item.fallbackPrice >= 0
        ? item.fallbackPrice
        : 0;
    const unitUsd = computeLicensePrice(baseUsd, item.licenseTier);
    subtotalUsd += unitUsd * qty;

    const label = catalogEntry?.title || item.title || item.id;
    const tierLabel = item.licenseTier === 'commercial' ? 'Commercial' : 'Personal';
    itemTitles.push(`${label} (${tierLabel} x${qty})`);
  }

  subtotalUsd = Math.round(subtotalUsd * 100) / 100;
  const normalizedCode = (params.promoCode || '').trim().toUpperCase();
  const discountRate = PROMO_CODES[normalizedCode] ?? 0;
  const appliedPromo = discountRate > 0 ? normalizedCode : null;
  const discountUsd = Math.round(subtotalUsd * discountRate * 100) / 100;
  const totalUsd = Math.max(0, Math.round((subtotalUsd - discountUsd) * 100) / 100);
  const totalZar = Math.round(totalUsd * USD_TO_ZAR_RATE * 100) / 100;

  const itemSummary =
    itemTitles.length === 1
      ? itemTitles[0].slice(0, 100)
      : `Jason Digital Media (${itemTitles.length} editions)`;

  return {
    subtotalUsd,
    discountUsd,
    totalUsd,
    totalZar,
    appliedPromo,
    itemTitles,
    itemSummary,
  };
}

export function phpUrlEncode(value: string): string {
  return encodeURIComponent(value.trim())
    .replace(/%20/g, '+')
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A')
    .replace(/~|%7E/g, '%7E');
}

export function buildPayFastParamString(
  fields: Record<string, string | undefined>,
  passphrase?: string,
): string {
  const parts: string[] = [];
  for (const [key, rawVal] of Object.entries(fields)) {
    if (key === 'signature') continue;
    if (rawVal === undefined || rawVal === null) continue;
    const trimmed = String(rawVal).trim();
    if (trimmed === '') continue;
    parts.push(`${key}=${phpUrlEncode(trimmed)}`);
  }

  let output = parts.join('&');
  const cleanPass = (passphrase || '').trim();
  if (cleanPass.length > 0) {
    output += `&passphrase=${phpUrlEncode(cleanPass)}`;
  }
  return output;
}
