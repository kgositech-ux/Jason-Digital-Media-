import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  FileText,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { LicenseTier, Product } from '../types';
import { formatCurrency } from '../utils/crmLogic';
import { USD_TO_ZAR_RATE, computeLicensePrice, formatZar } from '../utils/payfast';

interface ProductPageViewProps {
  product: Product;
  relatedProducts: Product[];
  cartCount: number;
  onBackToCatalog: () => void;
  onSelectProductPage: (product: Product) => void;
  onAddToCart: (product: Product, licenseTier: LicenseTier) => void;
  onBuyNow: (product: Product, licenseTier: LicenseTier) => void;
  onOpenCart: () => void;
}

export function ProductPageView({
  product,
  relatedProducts,
  cartCount,
  onBackToCatalog,
  onSelectProductPage,
  onAddToCart,
  onBuyNow,
  onOpenCart,
}: ProductPageViewProps) {
  const [licenseTier, setLicenseTier] = useState<LicenseTier>('personal');
  const [copiedLink, setCopiedLink] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const unitPriceUsd = computeLicensePrice(product.price, licenseTier);
  const unitPriceZar = Math.round(unitPriceUsd * USD_TO_ZAR_RATE * 100) / 100;
  const commercialPriceUsd = computeLicensePrice(product.price, 'commercial');

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/?product=${encodeURIComponent(product.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleAdd = () => {
    onAddToCart(product, licenseTier);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2500);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20 space-y-14">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
          <button
            type="button"
            onClick={onBackToCatalog}
            className="inline-flex items-center gap-1.5 font-medium text-stone-900 hover:underline underline-offset-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Storefront
          </button>
          <span aria-hidden="true">/</span>
          <span>{product.category}</span>
          <span aria-hidden="true">/</span>
          <span className="text-stone-800 font-medium truncate max-w-[260px] sm:max-w-md">
            {product.title}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-700 rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                Share Link Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Product Link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-900 rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0 tabular-nums"
          >
            <ShoppingBag className="w-4 h-4" />
            Bag ({cartCount})
          </button>
        </div>
      </div>

      {/* Payhip-inspired 2-column Product Page */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Column: Visual Preview, Editorial Overview, Contents & Specs */}
        <div className="lg:col-span-7 space-y-10">
          <div className="aspect-[4/3] w-full bg-stone-100 border border-stone-200 rounded-2xl overflow-hidden">
            {!imgFailed && product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={`${product.title} edition cover`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                <BookOpen className="w-10 h-10 text-stone-500 mb-3" />
                <p className="text-sm font-medium text-stone-700">{product.category}</p>
                <p className="text-lg font-semibold text-stone-900 mt-1">{product.title}</p>
              </div>
            )}
          </div>

          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-stone-900">
              About This Digital Edition
            </h2>
            <p className="text-base text-stone-700 leading-relaxed">{product.description}</p>
          </section>

          {product.tableOfContents && product.tableOfContents.length > 0 && (
            <section className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-stone-500" />
                <h2 className="text-sm font-semibold text-stone-900">
                  Inside This Edition — Table of Contents
                </h2>
              </div>
              <ol className="divide-y divide-stone-100">
                {product.tableOfContents.map((chapter, idx) => (
                  <li
                    key={idx}
                    className="py-3 first:pt-1 last:pb-0 flex items-center gap-4 text-sm text-stone-700"
                  >
                    <span className="font-mono text-xs text-stone-400 tabular-nums w-6">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{chapter}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
            <h2 className="text-sm font-semibold text-stone-900">What Is Included</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {product.highlights.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-stone-700">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
            <h2 className="text-sm font-semibold text-stone-900">File Specifications</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Formats</dt>
                <dd className="font-medium text-stone-900 mt-1">{product.formatSpec}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Scope</dt>
                <dd className="font-medium text-stone-900 mt-1">{product.pagesOrItems}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Download Size</dt>
                <dd className="font-medium text-stone-900 mt-1">
                  {product.fileSize || 'Instant Cloud ZIP'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Release</dt>
                <dd className="font-medium text-stone-900 mt-1">
                  {product.updatedLabel || 'December 2026'}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Right Column: Sticky Payhip-style Checkout Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2 border-b border-stone-100 pb-5">
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.pagesOrItems}</span>
                <span aria-hidden="true">·</span>
                <span>Instant Download</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900 leading-tight">
                {product.title}
              </h1>
              <p className="text-sm text-stone-600 pt-1">{product.summary}</p>
            </div>

            {/* Live License Pricing */}
            <div className="space-y-1">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-3xl font-semibold text-stone-900 tabular-nums">
                  {formatCurrency(unitPriceUsd)}
                </span>
                {licenseTier === 'personal' &&
                  product.originalPrice &&
                  product.originalPrice > product.price && (
                    <span className="font-mono text-base text-stone-400 line-through tabular-nums">
                      {formatCurrency(product.originalPrice)}
                    </span>
                  )}
              </div>
              <p className="text-xs font-mono text-stone-500 tabular-nums">
                PayFast Checkout Settlement: {formatZar(unitPriceZar)}
              </p>
            </div>

            {/* License Tier Selector */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-stone-900">Select License Tier</p>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => setLicenseTier('personal')}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    licenseTier === 'personal'
                      ? 'border-stone-900 bg-stone-50'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-stone-900">Personal License</span>
                    <span className="font-mono text-sm font-medium text-stone-900 tabular-nums">
                      {formatCurrency(product.price)}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-1">
                    Single creator or reader seat for personal projects and self-study.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setLicenseTier('commercial')}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    licenseTier === 'commercial'
                      ? 'border-stone-900 bg-stone-50'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-stone-900">
                      Commercial / Studio License
                    </span>
                    <span className="font-mono text-sm font-medium text-stone-900 tabular-nums">
                      {formatCurrency(commercialPriceUsd)}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-1">
                    Extended commercial client work & up to 10 studio team seats.
                  </p>
                </button>
              </div>
            </div>

            {/* PayFast Primary CTA + Cart Secondary CTA */}
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={() => onBuyNow(product, licenseTier)}
                className="w-full py-3.5 px-5 text-sm font-medium bg-stone-900 text-white rounded-xl hover:bg-stone-800 btn-interactive flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                Buy Now with PayFast — {formatCurrency(unitPriceUsd)}
              </button>

              <button
                type="button"
                onClick={handleAdd}
                className="w-full py-3 px-5 text-sm font-medium bg-white border border-stone-300 text-stone-900 rounded-xl hover:bg-stone-100 btn-interactive flex items-center justify-center gap-2"
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" />
                    Added to Shopping Bag
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    Add to Shopping Bag
                  </>
                )}
              </button>
            </div>

            {/* PayFast & Promo Assurance */}
            <div className="pt-4 border-t border-stone-200 space-y-2.5 text-xs text-stone-600">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  Secured via <strong className="text-stone-900">PayFast</strong> — Visa,
                  Mastercard, Instant EFT, SnapScan & Zapper.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                <span>
                  Promo codes <strong className="font-mono text-stone-900">STUDIO15</strong> (15%
                  off) or <strong className="font-mono text-stone-900">CREATOR20</strong> (20% off)
                  accepted in cart.
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Related Catalog Editions */}
      {relatedProducts.length > 0 && (
        <section className="pt-10 border-t border-stone-200 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-stone-900">
              More from Jason Digital Media
            </h2>
            <button
              type="button"
              onClick={onBackToCatalog}
              className="text-xs font-medium text-stone-700 underline underline-offset-4 hover:text-stone-900"
            >
              View Full Catalog
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {relatedProducts.map((rel) => (
              <article
                key={rel.id}
                className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col card-interactive"
              >
                <button
                  type="button"
                  onClick={() => onSelectProductPage(rel)}
                  className="aspect-[4/3] w-full bg-stone-100 overflow-hidden block text-left"
                >
                  <img
                    src={rel.imageUrl}
                    alt={rel.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </button>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <p className="text-xs text-stone-500">
                      {rel.category} · {rel.pagesOrItems}
                    </p>
                    <h3 className="text-sm font-semibold text-stone-900 mt-1">
                      <button
                        type="button"
                        onClick={() => onSelectProductPage(rel)}
                        className="text-left hover:underline underline-offset-4"
                      >
                        {rel.title}
                      </button>
                    </h3>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-stone-100">
                    <span className="font-mono text-sm font-medium text-stone-900 tabular-nums">
                      {formatCurrency(rel.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectProductPage(rel)}
                      className="text-xs font-medium text-stone-900 underline underline-offset-4 hover:text-stone-600"
                    >
                      Inspect Edition
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
