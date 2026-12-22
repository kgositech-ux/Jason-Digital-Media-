import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useFirebase } from '../context/FirebaseContext';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type { CartItem, LicenseTier, PayFastCheckoutResponse } from '../types';
import { computeCartTotals, formatCurrency } from '../utils/crmLogic';
import {
  PROMO_CODES,
  USD_TO_ZAR_RATE,
  calculateOrderSummary,
  computeLicensePrice,
  formatZar,
} from '../utils/payfast';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: string, licenseTier: LicenseTier, delta: number) => void;
  onRemoveItem: (productId: string, licenseTier: LicenseTier) => void;
  onClearCart: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const { user, signIn } = useFirebase();
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [sandboxCheckout, setSandboxCheckout] = useState<PayFastCheckoutResponse | null>(null);
  const [confirmedReceipt, setConfirmedReceipt] = useState<{
    orderRef: string;
    pfPaymentId?: string;
    totalUsd: number;
    totalZar: number;
    titles: string[];
  } | null>(null);

  useEffect(() => {
    if (user) {
      setBuyerName((prev) => prev || user.displayName || '');
      setBuyerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  const { itemCount } = computeCartTotals(items);

  const summary = useMemo(
    () =>
      calculateOrderSummary({
        items: items.map((i) => ({
          id: i.product.id,
          title: i.product.title,
          quantity: i.quantity,
          licenseTier: i.licenseTier,
          fallbackPrice: i.product.price,
        })),
        promoCode: appliedPromo,
      }),
    [items, appliedPromo],
  );

  if (!isOpen) return null;

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoInput.trim().toUpperCase();
    if (!cleaned) {
      setAppliedPromo('');
      setPromoFeedback(null);
      return;
    }
    if (PROMO_CODES[cleaned]) {
      setAppliedPromo(cleaned);
      setPromoFeedback({
        type: 'ok',
        text: `${cleaned} applied (${Math.round(PROMO_CODES[cleaned] * 100)}% off).`,
      });
    } else {
      setAppliedPromo('');
      setPromoFeedback({
        type: 'err',
        text: 'Code not recognized. Try STUDIO15 or CREATOR20.',
      });
    }
  };

  const handleCloseDrawer = () => {
    setConfirmedReceipt(null);
    setSandboxCheckout(null);
    setCheckoutError(null);
    onClose();
  };

  const handleStartPayFastCheckout = async () => {
    if (items.length === 0) return;
    setCheckoutError(null);

    const trimmedName = buyerName.trim();
    const trimmedEmail = buyerEmail.trim();
    if (trimmedName.length < 2) {
      setCheckoutError('Please enter your name for digital receipt delivery.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      setCheckoutError('Please enter a valid email address for receipt and download access.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/payfast/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerName: trimmedName,
          buyerEmail: trimmedEmail,
          promoCode: appliedPromo,
          items: items.map((i) => ({
            id: i.product.id,
            title: i.product.title,
            quantity: i.quantity,
            licenseTier: i.licenseTier,
            fallbackPrice: i.product.price,
          })),
        }),
      });

      const payload = (await response.json()) as PayFastCheckoutResponse & { error?: string };
      if (!response.ok) {
        setCheckoutError(payload.error || 'Could not initialize PayFast checkout.');
        return;
      }

      if (payload.configured && payload.actionUrl) {
        // Real PayFast merchant configured: submit signed POST form directly to PayFast gateway
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = payload.actionUrl;
        form.style.display = 'none';
        for (const [key, val] of Object.entries(payload.fields)) {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = key;
          input.value = String(val);
          form.appendChild(input);
        }
        document.body.appendChild(form);
        form.submit();
        return;
      }

      // Sandbox preview mode when server PayFast Secrets are not configured yet
      setSandboxCheckout(payload);
    } catch {
      setCheckoutError('Unable to reach the PayFast checkout service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxOutcome = async (outcome: 'completed' | 'cancelled') => {
    if (!sandboxCheckout) return;
    setSubmitting(true);
    setCheckoutError(null);
    const titles = items.map(
      (i) =>
        `${i.product.title} (${i.licenseTier === 'commercial' ? 'Commercial' : 'Personal'} x${i.quantity})`,
    );

    try {
      const res = await fetch('/api/payfast/sandbox-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: sandboxCheckout.orderId,
          outcome,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        order?: { orderId: string; pfPaymentId?: string; totalUsd: number; totalZar: number };
      };
      if (!res.ok || !data.order) {
        setCheckoutError(data.error || 'PayFast sandbox action failed.');
        return;
      }

      if (outcome === 'cancelled') {
        setSandboxCheckout(null);
        setCheckoutError(
          `PayFast checkout (${data.order.orderId}) was cancelled. Your bag items remain ready.`,
        );
        return;
      }

      if (user && user.emailVerified) {
        try {
          await addDoc(collection(db, 'orders'), {
            userId: user.uid,
            customerName: buyerName.trim() || user.displayName || user.email || 'Customer',
            totalAmount: data.order.totalUsd,
            itemTitles: titles.slice(0, 10),
            status: 'Completed',
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'orders');
        }
      }

      setConfirmedReceipt({
        orderRef: data.order.orderId,
        pfPaymentId: data.order.pfPaymentId,
        totalUsd: data.order.totalUsd,
        totalZar: data.order.totalZar,
        titles,
      });
      setSandboxCheckout(null);
      onClearCart();
    } catch {
      setCheckoutError('Network error completing PayFast sandbox payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Digital Shopping Cart"
      className="fixed inset-0 z-50 bg-stone-950/50 flex justify-end"
    >
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-stone-200">
        <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-stone-900">
              {sandboxCheckout ? 'PayFast Checkout' : 'Shopping Cart'}
            </h2>
            <p className="text-xs text-stone-500 tabular-nums">
              {sandboxCheckout
                ? `Order ${sandboxCheckout.orderId}`
                : `${itemCount} ${itemCount === 1 ? 'edition' : 'editions'} selected`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close shopping cart"
            onClick={handleCloseDrawer}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {checkoutError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{checkoutError}</span>
            </div>
          )}

          {confirmedReceipt ? (
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="w-5 h-5" />
                <span className="text-sm font-semibold">PayFast Payment Confirmed</span>
              </div>
              <div className="text-xs font-mono text-stone-500 space-y-1">
                <p>Order #{confirmedReceipt.orderRef}</p>
                {confirmedReceipt.pfPaymentId && (
                  <p>PayFast Ref: {confirmedReceipt.pfPaymentId}</p>
                )}
              </div>
              <ul className="space-y-1.5 text-sm text-stone-700 border-t border-stone-200 pt-3">
                {confirmedReceipt.titles.map((title, i) => (
                  <li key={i}>{title}</li>
                ))}
              </ul>
              <div className="pt-3 border-t border-stone-200 space-y-1 text-sm font-mono tabular-nums">
                <p className="font-semibold text-stone-900">
                  Total Paid: {formatCurrency(confirmedReceipt.totalUsd)}
                </p>
                <p className="text-xs text-stone-500">
                  Settled via PayFast: {formatZar(confirmedReceipt.totalZar)}
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={() => void signIn()}
                  className="w-full px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg text-stone-800 hover:bg-stone-100"
                >
                  Sign in with Google to save library to Cloud
                </button>
              )}
            </div>
          ) : sandboxCheckout ? (
            <div className="space-y-5">
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-900">
                    PayFast Sandbox Gateway Preview
                  </span>
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Server secrets <code className="font-mono">PAYFAST_MERCHANT_ID</code> and{' '}
                  <code className="font-mono">PAYFAST_MERCHANT_KEY</code> are not configured yet, so
                  you can complete or cancel this signed PayFast transaction in preview mode below.
                </p>

                <dl className="space-y-2 text-xs border-t border-stone-200 pt-3">
                  <div className="flex justify-between gap-4">
                    <dt className="text-stone-500">Merchant Order ID</dt>
                    <dd className="font-mono text-stone-900">{sandboxCheckout.orderId}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-stone-500">Item Summary</dt>
                    <dd className="text-stone-900 text-right">{sandboxCheckout.summary.itemSummary}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-stone-500">Amount (ZAR)</dt>
                    <dd className="font-mono font-semibold text-stone-900">
                      {formatZar(sandboxCheckout.summary.totalZar)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-stone-500">ITN Webhook URL</dt>
                    <dd className="font-mono text-[11px] text-stone-600 truncate max-w-[190px]">
                      {sandboxCheckout.fields.notify_url}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSandboxOutcome('completed')}
                  className="w-full py-3 px-4 text-sm font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50"
                >
                  {submitting
                    ? 'Confirming PayFast Payment...'
                    : `Complete Sandbox Payment (${formatZar(sandboxCheckout.summary.totalZar)})`}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSandboxOutcome('cancelled')}
                  className="w-full py-2.5 px-4 text-xs font-medium bg-white border border-stone-300 text-stone-700 rounded-lg hover:bg-stone-100 disabled:opacity-50"
                >
                  Cancel & Return to Cart
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-medium text-stone-900">Your shopping cart is empty</p>
              <p className="text-xs text-stone-500">
                Add ebooks, templates, or PDF playbooks from the storefront or product pages.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {items.map((item) => {
                  const unitPrice = computeLicensePrice(item.product.price, item.licenseTier);
                  return (
                    <div
                      key={`${item.product.id}-${item.licenseTier}`}
                      className="flex gap-4 pb-4 border-b border-stone-100"
                    >
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-16 object-cover rounded-lg border border-stone-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-stone-900 truncate">
                            {item.product.title}
                          </h3>
                          <button
                            type="button"
                            aria-label={`Remove ${item.product.title}`}
                            onClick={() => onRemoveItem(item.product.id, item.licenseTier)}
                            className="text-stone-400 hover:text-red-700 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-stone-500">
                          {item.licenseTier === 'commercial'
                            ? 'Commercial / Studio License'
                            : 'Personal License'}{' '}
                          · {item.product.formatSpec}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <div className="inline-flex items-center border border-stone-300 rounded-md">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${item.product.title}`}
                              onClick={() => onUpdateQty(item.product.id, item.licenseTier, -1)}
                              className="p-1 text-stone-600 hover:text-stone-900"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${item.product.title}`}
                              onClick={() => onUpdateQty(item.product.id, item.licenseTier, 1)}
                              className="p-1 text-stone-600 hover:text-stone-900"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-sm font-mono font-medium text-stone-900 tabular-nums">
                            {formatCurrency(unitPrice * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Promo Code Form */}
              <form onSubmit={handleApplyPromo} className="space-y-2 pt-1">
                <label
                  htmlFor="cart-promo-code"
                  className="text-xs font-medium text-stone-700 flex items-center gap-1.5"
                >
                  <Tag className="w-3.5 h-3.5 text-stone-400" />
                  Promo Code (e.g. STUDIO15, CREATOR20)
                </label>
                <div className="flex gap-2">
                  <input
                    id="cart-promo-code"
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Enter code"
                    className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 text-xs font-medium bg-stone-100 border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-200 transition-colors"
                  >
                    Apply
                  </button>
                </div>
                {promoFeedback && (
                  <p
                    className={`text-xs ${
                      promoFeedback.type === 'ok' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {promoFeedback.text}
                  </p>
                )}
              </form>

              {/* Buyer Delivery Info for PayFast */}
              <div className="space-y-3 pt-2 border-t border-stone-200">
                <p className="text-xs font-semibold text-stone-900">
                  Buyer Details for PayFast Receipt
                </p>
                <div className="space-y-2.5">
                  <div>
                    <label htmlFor="payfast-buyer-name" className="block text-xs text-stone-600 mb-1">
                      Full Name
                    </label>
                    <input
                      id="payfast-buyer-name"
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Howard Magan"
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="payfast-buyer-email"
                      className="block text-xs text-stone-600 mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      id="payfast-buyer-email"
                      type="email"
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="buyer@example.com"
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {items.length > 0 && !confirmedReceipt && !sandboxCheckout && (
          <div className="p-6 border-t border-stone-200 bg-stone-50 space-y-4">
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-stone-600">
                <span>Subtotal (USD)</span>
                <span className="font-mono tabular-nums">{formatCurrency(summary.subtotalUsd)}</span>
              </div>
              {summary.discountUsd > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Promo ({summary.appliedPromo})</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(summary.discountUsd)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm font-semibold text-stone-900 pt-1.5 border-t border-stone-200">
                <span>Total (USD)</span>
                <span className="font-mono tabular-nums">{formatCurrency(summary.totalUsd)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>PayFast ZAR Settlement (1 USD = R {USD_TO_ZAR_RATE.toFixed(0)})</span>
                <span className="font-mono font-medium text-stone-900 tabular-nums">
                  {formatZar(summary.totalZar)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleStartPayFastCheckout()}
              className="w-full py-3 px-4 text-sm font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {submitting
                ? 'Preparing PayFast...'
                : `Checkout with PayFast (${formatZar(summary.totalZar)})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
