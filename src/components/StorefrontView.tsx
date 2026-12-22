import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Copy,
  Mail,
  MapPin,
  MessageSquare,
  Search,
  Send,
  ShoppingBag,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useFirebase } from '../context/FirebaseContext';
import { HERO_IMAGE_URL } from '../data/seedCatalog';
import { PRIMARY_ADMIN_EMAIL, db } from '../firebase';
import type { LicenseTier, Product, ProductCategory, SocialPlatform } from '../types';
import {
  type ProductSortOption,
  filterProducts,
  formatCurrency,
  sortProducts,
} from '../utils/crmLogic';
import { SOCIAL_PLATFORMS, sanitizeText, validateLeadInput } from '../utils/validation';

interface StorefrontViewProps {
  products: Product[];
  cartCount: number;
  onAddToCart: (product: Product, licenseTier?: LicenseTier) => void;
  onSelectProductPage: (product: Product) => void;
  onOpenCart: () => void;
  onOpenChat: () => void;
  onNavigateToBlog: () => void;
  onNavigateToLeads: () => void;
}

const CATEGORIES: (ProductCategory | 'All')[] = [
  'All',
  'Ebooks',
  'Templates',
  'PDFs',
  'Bundles',
];

const STUDIO_ADDRESS = '563 Rondell Street, Fourways, Johannesburg, 2191';

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Choose Your Edition & License',
    description:
      'Inspect table-of-contents previews, file formats, and page specs on every product page. Switch seamlessly between Personal and 10-seat Commercial Studio rights.',
  },
  {
    step: '02',
    title: 'Checkout Securely with PayFast',
    description:
      'Apply promo codes like STUDIO15 or CREATOR20 in your shopping cart and settle in ZAR via Visa, Mastercard, Instant EFT, SnapScan, or Zapper.',
  },
  {
    step: '03',
    title: 'Instant Download & Revisions',
    description:
      'Unlock immediate cloud delivery after checkout confirmation alongside lifetime edition updates and direct support from our Fourways studio.',
  },
];

const BENEFITS_GRID = [
  {
    span: 'lg:col-span-7',
    index: '01',
    title: 'Built for Johannesburg & Global Digital Teams',
    body: 'Headquartered at 563 Rondell Street in Fourways, our editorial systems, client proposal PDFs, and Notion workflows support agencies across Sandton, Johannesburg, and worldwide remote studios.',
  },
  {
    span: 'lg:col-span-5',
    index: '02',
    title: 'South African PayFast Settlement',
    body: 'Checkout calculates transparent USD and ZAR totals automatically with Instant EFT, SnapScan, Zapper, and card processing.',
  },
  {
    span: 'lg:col-span-5',
    index: '03',
    title: 'Zero Print Lead Times',
    body: 'Download crisp PDF, ePub, Figma, and Notion masters immediately instead of waiting on courier dispatch or physical print runs.',
  },
  {
    span: 'lg:col-span-7',
    index: '04',
    title: 'Dual Personal & Commercial Studio Licensing',
    body: 'Start with a single creator seat or upgrade any edition on its product page to cover client deliverables and up to 10 studio seats.',
  },
  {
    span: 'lg:col-span-7',
    index: '05',
    title: 'Direct Studio Support & Live Chat',
    body: 'Need custom template onboarding or bulk team licensing? Connect in real time with our Fourways editorial desk or log a project inquiry below.',
  },
  {
    span: 'lg:col-span-5',
    index: '06',
    title: 'Continuous 2026–2027 Updates',
    body: 'Every flagship publication includes future typographic and workflow revisions at zero extra renewal cost.',
  },
];

function ProductArtwork({
  src,
  alt,
  title,
  category,
}: {
  src: string;
  alt: string;
  title: string;
  category: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="w-full h-full bg-stone-200/70 flex flex-col items-center justify-center p-6 text-center">
        <BookOpen className="w-8 h-8 text-stone-500 mb-2" />
        <p className="text-xs font-medium text-stone-600">{category}</p>
        <p className="text-sm font-semibold text-stone-800 mt-1 line-clamp-2">{title}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

export function StorefrontView({
  products,
  cartCount,
  onAddToCart,
  onSelectProductPage,
  onOpenCart,
  onOpenChat,
  onNavigateToBlog,
  onNavigateToLeads,
}: StorefrontViewProps) {
  const { user } = useFirebase();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'All'>('All');
  const [sortBy, setSortBy] = useState<ProductSortOption>('featured');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  // Local Contact Form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactPlatform, setContactPlatform] = useState<SocialPlatform>('Google Search');
  const [contactNotes, setContactNotes] = useState('');
  const [contactErrors, setContactErrors] = useState<string[]>([]);
  const [submittingContact, setSubmittingContact] = useState(false);
  const [contactConfirmation, setContactConfirmation] = useState<{
    referenceId: string;
    cloudSaved: boolean;
  } | null>(null);

  const visibleProducts = useMemo(() => {
    const filtered = filterProducts(products, searchQuery, selectedCategory);
    return sortProducts(filtered, sortBy);
  }, [products, searchQuery, selectedCategory, sortBy]);

  const smoothScrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(STUDIO_ADDRESS);
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 2200);
    } catch {
      setCopiedAddress(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactConfirmation(null);

    const validation = validateLeadInput({
      name: contactName,
      phone: contactPhone,
      email: contactEmail,
      socialPlatform: contactPlatform,
      status: 'New',
      notes: contactNotes,
    });

    const trimmedMsg = sanitizeText(contactNotes, 500);
    const errors = [...validation.errors];
    if (trimmedMsg.length < 5) {
      errors.push('Please include a brief message about what you are looking for.');
    }

    if (errors.length > 0) {
      setContactErrors(errors);
      return;
    }

    setContactErrors([]);
    setSubmittingContact(true);

    try {
      let cloudSaved = false;
      let referenceId = `INQ-${Date.now().toString(36).toUpperCase()}`;

      if (user && user.emailVerified) {
        const ref = await addDoc(collection(db, 'leads'), {
          name: sanitizeText(contactName, 120),
          phone: sanitizeText(contactPhone, 40),
          email: sanitizeText(contactEmail, 160),
          socialPlatform: contactPlatform,
          status: 'New',
          notes: trimmedMsg,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        referenceId = ref.id.slice(0, 8).toUpperCase();
        cloudSaved = true;
      } else {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: sanitizeText(contactName, 120),
            email: sanitizeText(contactEmail, 160),
            phone: sanitizeText(contactPhone, 40),
            socialPlatform: contactPlatform,
            message: trimmedMsg,
          }),
        });
        const data = (await res.json()) as { error?: string; referenceId?: string };
        if (!res.ok) {
          setContactErrors([data.error || 'Unable to submit inquiry. Please check your details.']);
          return;
        }
        if (data.referenceId) referenceId = data.referenceId;
      }

      setContactConfirmation({ referenceId, cloudSaved });
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setContactNotes('');
    } catch {
      setContactErrors(['Network error sending your message. Please try again or use Live Chat.']);
    } finally {
      setSubmittingContact(false);
    }
  };

  return (
    <div className="space-y-20 pb-24">
      {/* Background-Image Editorial Hero & Hero Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8">
        <div className="relative rounded-2xl overflow-hidden border border-stone-900/15 bg-gradient-to-br from-stone-900 to-stone-800 min-h-[460px] sm:min-h-[520px] lg:min-h-[560px] flex items-end sm:items-center">
          {!heroImgFailed && (
            <img
              src={HERO_IMAGE_URL}
              alt="Jason Digital Media Fourways studio desk showcasing digital editions and workspace products"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-stone-950/95 via-stone-950/85 to-stone-950/55 sm:bg-gradient-to-r sm:from-stone-950/92 sm:via-stone-950/75 sm:to-stone-950/30"
          />

          <div className="relative z-10 w-full px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16 max-w-2xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-stone-950/55 backdrop-blur-md border border-white/20 text-xs font-medium text-stone-100">
              <MapPin className="w-3.5 h-3.5 text-stone-200 shrink-0" />
              <span>Fourways · Johannesburg · 563 Rondell St</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.06] font-semibold text-[#FAF9F6]">
              Leading digital media in Fourways.
            </h1>

            <p className="text-base sm:text-lg text-stone-200 leading-relaxed max-w-xl">
              Discover curated ebooks, interactive PDF files, workspace templates, habit trackers, and income budget spreadsheets built in Fourways — with instant cloud delivery and secure PayFast checkout.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => smoothScrollTo('digital-catalog')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#FAF9F6] text-stone-900 rounded-lg hover:bg-white btn-interactive whitespace-nowrap shrink-0"
              >
                Explore Digital Catalog
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => smoothScrollTo('how-it-works')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-white/10 backdrop-blur-md border border-white/25 rounded-lg hover:bg-white/20 btn-interactive whitespace-nowrap shrink-0"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={onNavigateToBlog}
                className="inline-flex items-center gap-2 px-3 py-3 text-sm font-medium text-stone-200 hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Read the Blog
              </button>
            </div>
          </div>
        </div>

        {/* Hero Features Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10 pt-8 border-t border-stone-200">
          <div className="bg-white border border-stone-200 rounded-xl p-4 card-interactive">
            <p className="text-xs font-medium text-stone-500">01. Instant Cloud Delivery</p>
            <p className="text-sm font-semibold text-stone-900 mt-1">
              PDF, ePub, Notion & Figma Masters
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-4 card-interactive">
            <p className="text-xs font-medium text-stone-500">02. PayFast ZAR Checkout</p>
            <p className="text-sm font-semibold text-stone-900 mt-1">
              Cards, Instant EFT & SnapScan
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-4 card-interactive">
            <p className="text-xs font-medium text-stone-500">03. Dual Licensing</p>
            <p className="text-sm font-semibold text-stone-900 mt-1">
              Personal or 10-Seat Studio Rights
            </p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-4 card-interactive">
            <p className="text-xs font-medium text-stone-500">04. Fourways Studio</p>
            <button
              type="button"
              onClick={() => smoothScrollTo('contact-studio')}
              className="text-sm font-semibold text-stone-900 underline underline-offset-4 hover:text-stone-600 mt-1 text-left"
            >
              563 Rondell St · Direct Contact
            </button>
          </div>
        </div>
      </section>

      {/* Storefront Catalog */}
      <section
        id="digital-catalog"
        className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
          <div>
            <h2 className="font-display text-3xl font-semibold text-stone-900">
              Digital Storefront
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Curated ebooks, operational templates, and interactive PDF guides published in Johannesburg.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-stone-300 text-stone-900 rounded-lg hover:bg-stone-100 btn-interactive whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              Bag ({cartCount})
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
              aria-label="Sort products"
              className="px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ebooks, templates, PDFs"
                aria-label="Search digital products"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>
          </div>
        </div>

        {/* Interactive Category Tabs */}
        <div
          role="tablist"
          aria-label="Filter products by category"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-all duration-200 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Product Grid */}
        {visibleProducts.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-12 text-center space-y-3">
            <p className="text-base font-medium text-stone-900">
              No digital products matched your search
            </p>
            <p className="text-sm text-stone-600">
              Try clearing your search term or selecting All categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setSortBy('featured');
              }}
              className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg btn-interactive"
            >
              Reset Catalog Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {visibleProducts.map((product) => (
              <article
                key={product.id}
                className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col card-interactive"
              >
                <button
                  type="button"
                  onClick={() => onSelectProductPage(product)}
                  aria-label={`Open product page for ${product.title}`}
                  className="aspect-[4/3] w-full bg-stone-100 overflow-hidden block text-left"
                >
                  <ProductArtwork
                    src={product.imageUrl}
                    alt={`${product.title} studio preview`}
                    title={product.title}
                    category={product.category}
                  />
                </button>

                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span>{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.pagesOrItems}</span>
                    </div>

                    <h3 className="text-base font-semibold text-stone-900 leading-snug">
                      <button
                        type="button"
                        onClick={() => onSelectProductPage(product)}
                        className="text-left hover:underline underline-offset-4"
                      >
                        {product.title}
                      </button>
                    </h3>

                    <p className="text-sm text-stone-600 line-clamp-2">{product.summary}</p>
                  </div>

                  <div className="pt-4 border-t border-stone-100 flex items-center justify-between gap-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-sm font-medium text-stone-900 tabular-nums">
                        {formatCurrency(product.price)}
                      </span>
                      {product.originalPrice && product.originalPrice > product.price && (
                        <span className="font-mono text-xs text-stone-400 line-through tabular-nums">
                          {formatCurrency(product.originalPrice)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProductPage(product)}
                        className="px-3 py-1.5 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-100 btn-interactive whitespace-nowrap shrink-0"
                      >
                        View Page
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddToCart(product, 'personal')}
                        className="px-3.5 py-1.5 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 btn-interactive whitespace-nowrap shrink-0"
                      >
                        Add to Bag
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* How It Works Section */}
      <section
        id="how-it-works"
        className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="text-xs font-medium text-stone-500">Purchase & Delivery Workflow</p>
            <h2 className="font-display text-3xl font-semibold text-stone-900 mt-1">
              How It Works
            </h2>
          </div>
          <button
            type="button"
            onClick={() => smoothScrollTo('digital-catalog')}
            className="text-xs font-medium text-stone-900 underline underline-offset-4 hover:text-stone-600 self-start md:self-auto"
          >
            Jump back to Digital Storefront
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <div
              key={item.step}
              className="bg-white border border-stone-200 rounded-xl p-6 sm:p-7 space-y-4 card-interactive"
            >
              <span className="font-mono text-xs font-medium text-stone-400 tabular-nums">
                Step {item.step}
              </span>
              <h3 className="text-lg font-semibold text-stone-900">{item.title}</h3>
              <p className="text-sm text-stone-600 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits Grid Section */}
      <section
        id="benefits"
        className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="border-b border-stone-200 pb-6">
          <p className="text-xs font-medium text-stone-500">
            Why Studios Across Fourways & Johannesburg Choose Us
          </p>
          <h2 className="font-display text-3xl font-semibold text-stone-900 mt-1">
            Built for Speed, Clarity & Local Checkout
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {BENEFITS_GRID.map((benefit) => (
            <div
              key={benefit.index}
              className={`${benefit.span} bg-white border border-stone-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-4 card-interactive`}
            >
              <div className="space-y-2.5">
                <p className="font-mono text-xs text-stone-400 tabular-nums">{benefit.index}.</p>
                <h3 className="text-lg font-semibold text-stone-900">{benefit.title}</h3>
                <p className="text-sm text-stone-600 leading-relaxed max-w-2xl">{benefit.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Contact Section (Fourways, Johannesburg Local SEO + Inquiry Form) */}
      <section
        id="contact-studio"
        className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="border-b border-stone-200 pb-6">
          <p className="text-xs font-medium text-stone-500">
            Fourways Publishing Desk · Local Inquiries & Licensing
          </p>
          <h2 className="font-display text-3xl font-semibold text-stone-900 mt-1">
            Contact Jason Digital Media
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Local Studio Address & Quick Actions */}
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-8">
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-xl font-semibold text-stone-900">
                  Fourways Studio Office
                </h3>
                <p className="text-sm text-stone-600 mt-1.5 leading-relaxed">
                  Serving digital publishers, creative teams, and businesses in Fourways, Sandton, Johannesburg, and worldwide.
                </p>
              </div>

              <dl className="space-y-4 text-sm border-t border-stone-100 pt-5">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-stone-500 shrink-0 mt-1" />
                  <div>
                    <dt className="text-xs text-stone-500">Studio Address</dt>
                    <dd className="font-medium text-stone-900 mt-0.5">{STUDIO_ADDRESS}</dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-stone-500 shrink-0 mt-1" />
                  <div>
                    <dt className="text-xs text-stone-500">Studio Hours (SAST)</dt>
                    <dd className="font-medium text-stone-900 mt-0.5">
                      Monday – Friday · 08:30 – 17:00
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-stone-500 shrink-0 mt-1" />
                  <div>
                    <dt className="text-xs text-stone-500">Admin & Licensing Desk</dt>
                    <dd className="font-medium text-stone-900 mt-0.5">{PRIMARY_ADMIN_EMAIL}</dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="space-y-3 pt-4 border-t border-stone-100">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleCopyAddress()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-white border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-100 btn-interactive whitespace-nowrap shrink-0"
                >
                  {copiedAddress ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Address Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Address
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenChat}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 btn-interactive whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Open Live Studio Chat
                </button>
              </div>
              <button
                type="button"
                onClick={onNavigateToLeads}
                className="text-xs text-stone-500 underline underline-offset-4 hover:text-stone-900"
              >
                Admin: View Submitted Inquiries in Database Development
              </button>
            </div>
          </div>

          {/* Direct Inquiry Form */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8">
            <h3 className="font-display text-xl font-semibold text-stone-900">
              Send a Studio Inquiry
            </h3>
            <p className="text-sm text-stone-600 mt-1">
              Ask about custom team bundles, invoicing in ZAR, or digital publishing consultations.
            </p>

            {contactConfirmation && (
              <div className="mt-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-start gap-2.5">
                <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Inquiry received — Reference #{contactConfirmation.referenceId}
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {contactConfirmation.cloudSaved
                      ? 'Logged directly in Firebase Database Development for follow-up.'
                      : 'Our Fourways studio team has received your inquiry and will reply shortly.'}
                  </p>
                </div>
              </div>
            )}

            {contactErrors.length > 0 && (
              <ul className="mt-5 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                {contactErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}

            <form onSubmit={(e) => void handleContactSubmit(e)} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-stone-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Thabo Mokoena"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-stone-700 mb-1">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="thabo@studio.co.za"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-medium text-stone-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+27 11 555 0148"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-platform"
                    className="block text-xs font-medium text-stone-700 mb-1"
                  >
                    How Did You Find Us?
                  </label>
                  <select
                    id="contact-platform"
                    value={contactPlatform}
                    onChange={(e) => setContactPlatform(e.target.value as SocialPlatform)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                  >
                    {SOCIAL_PLATFORMS.map((platform) => (
                      <option key={platform} value={platform}>
                        {platform}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="contact-notes" className="block text-xs font-medium text-stone-700 mb-1">
                  Message or Licensing Request
                </label>
                <textarea
                  id="contact-notes"
                  rows={3}
                  value={contactNotes}
                  onChange={(e) => setContactNotes(e.target.value)}
                  placeholder="Tell us which ebooks, templates, or studio licenses you need..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>

              <button
                type="submit"
                disabled={submittingContact}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50 btn-interactive"
              >
                <Send className="w-4 h-4" />
                {submittingContact ? 'Sending Inquiry...' : 'Send Studio Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
