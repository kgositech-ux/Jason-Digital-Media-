import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { AccountView } from './components/AccountView';
import { AnalyticsDashboardView } from './components/AnalyticsDashboardView';
import { BlogView } from './components/BlogView';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeadsDashboardView } from './components/LeadsDashboardView';
import { LiveChatDrawer } from './components/LiveChatDrawer';
import { Navbar } from './components/Navbar';
import { ProductPageView } from './components/ProductPageView';
import { StorefrontView } from './components/StorefrontView';
import { FirebaseProvider } from './context/FirebaseContext';
import { SEED_POSTS, SEED_PRODUCTS } from './data/seedCatalog';
import { PRIMARY_ADMIN_EMAIL, db } from './firebase';
import type { AppTab, BlogPost, CartItem, LicenseTier, Product, SocialPlatform } from './types';
import { computeCartTotals } from './utils/crmLogic';
import { formatZar } from './utils/payfast';

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTab>('store');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('product');
  });
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [posts, setPosts] = useState<BlogPost[]>(SEED_POSTS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [crmPlatformFilter, setCrmPlatformFilter] = useState<SocialPlatform | 'All'>('All');
  const [payfastNotice, setPayfastNotice] = useState<{
    outcome: 'success' | 'cancelled';
    orderId: string;
    totalZar?: number;
    pfPaymentId?: string | null;
  } | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, selectedProductId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pfState = params.get('payfast');
    const orderId = params.get('m_payment_id');
    if (pfState === 'success' || pfState === 'cancelled') {
      if (orderId) {
        void fetch(`/api/payfast/status/${encodeURIComponent(orderId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { status?: string; totalZar?: number; pfPaymentId?: string | null } | null) => {
            setPayfastNotice({
              outcome: pfState === 'success' && data?.status !== 'Cancelled' ? 'success' : 'cancelled',
              orderId,
              totalZar: data?.totalZar,
              pfPaymentId: data?.pfPaymentId,
            });
          })
          .catch(() => {
            setPayfastNotice({ outcome: pfState, orderId });
          });
      } else {
        setPayfastNotice({ outcome: pfState, orderId: 'PayFast Checkout' });
      }
      if (pfState === 'success') {
        setCart([]);
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const loadCatalogFromCloud = useCallback(async () => {
    try {
      const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(30));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const cloudList: Product[] = snap.docs.map((d) => {
          const data = d.data();
          const seedFallback = SEED_PRODUCTS.find((p) => p.id === d.id);
          return {
            id: d.id,
            title: String(data.title ?? ''),
            category: (data.category as Product['category']) || 'Ebooks',
            price: Number(data.price ?? 0),
            originalPrice:
              typeof data.originalPrice === 'number'
                ? data.originalPrice
                : seedFallback?.originalPrice,
            formatSpec: String(data.formatSpec ?? 'PDF'),
            pagesOrItems: String(data.pagesOrItems ?? ''),
            fileSize: typeof data.fileSize === 'string' ? data.fileSize : seedFallback?.fileSize,
            updatedLabel:
              typeof data.updatedLabel === 'string'
                ? data.updatedLabel
                : seedFallback?.updatedLabel,
            summary: String(data.summary ?? ''),
            description: String(data.description ?? ''),
            imageUrl: String(data.imageUrl ?? SEED_PRODUCTS[0].imageUrl),
            highlights: Array.isArray(data.highlights) ? (data.highlights as string[]) : [],
            tableOfContents: Array.isArray(data.tableOfContents)
              ? (data.tableOfContents as string[])
              : seedFallback?.tableOfContents,
            ownerId: String(data.ownerId ?? ''),
          };
        });
        setProducts(cloudList);
      } else {
        setProducts(SEED_PRODUCTS);
      }
    } catch {
      setProducts(SEED_PRODUCTS);
    }
  }, []);

  const loadPostsFromCloud = useCallback(async () => {
    try {
      const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(30));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const cloudList: BlogPost[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            topic: (data.topic as BlogPost['topic']) || 'Digital Publishing',
            authorName: String(data.authorName ?? 'Jason Digital Media'),
            readTime: String(data.readTime ?? '5 min read'),
            excerpt: String(data.excerpt ?? ''),
            content: String(data.content ?? ''),
            imageUrl: String(data.imageUrl ?? SEED_POSTS[0].imageUrl),
            publishedDate: String(data.publishedDate ?? ''),
            ownerId: String(data.ownerId ?? ''),
          };
        });
        setPosts(cloudList);
      } else {
        setPosts(SEED_POSTS);
      }
    } catch {
      setPosts(SEED_POSTS);
    }
  }, []);

  useEffect(() => {
    void loadCatalogFromCloud();
    void loadPostsFromCloud();
  }, [loadCatalogFromCloud, loadPostsFromCloud]);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    setSelectedProductId(null);
    if (tab !== 'dashboard') {
      setCrmPlatformFilter('All');
    }
    if (window.location.search.includes('product=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handleSelectProductPage = (product: Product) => {
    setActiveTab('store');
    setSelectedProductId(product.id);
  };

  const handleAddToCart = (
    product: Product,
    licenseTier: LicenseTier = 'personal',
    openDrawer = true,
  ) => {
    setCart((prev) => {
      const existing = prev.find(
        (item) => item.product.id === product.id && item.licenseTier === licenseTier,
      );
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id && item.licenseTier === licenseTier
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...prev, { product, quantity: 1, licenseTier }];
    });
    if (openDrawer) {
      setCartOpen(true);
    }
  };

  const handleUpdateQty = (productId: string, licenseTier: LicenseTier, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId && item.licenseTier === licenseTier
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (productId: string, licenseTier: LicenseTier) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && item.licenseTier === licenseTier)),
    );
  };

  const activeProduct = useMemo(
    () => (selectedProductId ? products.find((p) => p.id === selectedProductId) ?? null : null),
    [products, selectedProductId],
  );

  const relatedProducts = useMemo(() => {
    if (!activeProduct) return [];
    return products
      .filter((p) => p.id !== activeProduct.id)
      .sort((a, b) => {
        const aSame = a.category === activeProduct.category ? 0 : 1;
        const bSame = b.category === activeProduct.category ? 0 : 1;
        return aSame - bSame;
      })
      .slice(0, 3);
  }, [products, activeProduct]);

  const { itemCount } = computeCartTotals(cart);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
      <Navbar activeTab={activeTab} onSelectTab={handleSelectTab} />

      {payfastNotice && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6">
          <div
            className={`rounded-xl border px-4 py-3.5 flex items-center justify-between gap-4 text-sm ${
              payfastNotice.outcome === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {payfastNotice.outcome === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />
              )}
              <span>
                {payfastNotice.outcome === 'success'
                  ? `PayFast payment received for order ${payfastNotice.orderId}${
                      typeof payfastNotice.totalZar === 'number'
                        ? ` (${formatZar(payfastNotice.totalZar)})`
                        : ''
                    }.`
                  : `PayFast checkout was cancelled for order ${payfastNotice.orderId}.`}
              </span>
            </div>
            <button
              type="button"
              aria-label="Dismiss payment notice"
              onClick={() => setPayfastNotice(null)}
              className="p-1 rounded hover:bg-black/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'store' && activeProduct && (
          <ProductPageView
            product={activeProduct}
            relatedProducts={relatedProducts}
            cartCount={itemCount}
            onBackToCatalog={() => setSelectedProductId(null)}
            onSelectProductPage={handleSelectProductPage}
            onAddToCart={(product, tier) => handleAddToCart(product, tier, false)}
            onBuyNow={(product, tier) => handleAddToCart(product, tier, true)}
            onOpenCart={() => setCartOpen(true)}
          />
        )}

        {activeTab === 'store' && !activeProduct && (
          <StorefrontView
            products={products}
            cartCount={itemCount}
            onAddToCart={(product, tier) => handleAddToCart(product, tier ?? 'personal', true)}
            onSelectProductPage={handleSelectProductPage}
            onOpenCart={() => setCartOpen(true)}
            onOpenChat={() => setChatOpen(true)}
            onNavigateToBlog={() => handleSelectTab('blog')}
            onNavigateToLeads={() => handleSelectTab('dashboard')}
          />
        )}

        {activeTab === 'blog' && (
          <BlogView posts={posts} onOpenChat={() => setChatOpen(true)} />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsDashboardView
            products={products}
            posts={posts}
            onOpenLeadsWithPlatform={(platform) => {
              setCrmPlatformFilter(platform ?? 'All');
              setActiveTab('dashboard');
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <LeadsDashboardView
            products={products}
            posts={posts}
            initialPlatformFilter={crmPlatformFilter}
            onProductsChanged={() => void loadCatalogFromCloud()}
            onPostsChanged={() => void loadPostsFromCloud()}
          />
        )}

        {activeTab === 'account' && <AccountView />}
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-stone-900">
              Jason Digital Media
            </p>
            <p className="text-xs text-stone-500">
              563 Rondell Street, Fourways, Johannesburg · PayFast Checkout · Admin: {PRIMARY_ADMIN_EMAIL}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-stone-600">
            <button
              type="button"
              onClick={() => handleSelectTab('store')}
              className="hover:text-stone-900 transition-colors"
            >
              Digital Store
            </button>
            <button
              type="button"
              onClick={() => {
                handleSelectTab('store');
                setTimeout(() => {
                  document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              }}
              className="hover:text-stone-900 transition-colors"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => {
                handleSelectTab('store');
                setTimeout(() => {
                  document.getElementById('contact-studio')?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              }}
              className="hover:text-stone-900 transition-colors"
            >
              Fourways Contact
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('blog')}
              className="hover:text-stone-900 transition-colors"
            >
              Blog
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('analytics')}
              className="hover:text-stone-900 transition-colors"
            >
              Analytics
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('dashboard')}
              className="hover:text-stone-900 transition-colors"
            >
              Database Development
            </button>
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="hover:text-stone-900 transition-colors"
            >
              Live Chat
            </button>
          </div>
        </div>
      </footer>

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
      />

      <LiveChatDrawer
        isOpen={chatOpen}
        onOpenChange={setChatOpen}
        onNavigateToLeads={() => {
          setChatOpen(false);
          handleSelectTab('dashboard');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <AppShell />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
