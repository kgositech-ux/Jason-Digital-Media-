import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useFirebase } from '../context/FirebaseContext';
import {
  SEED_PREVIEW_JOINERS,
  SEED_PREVIEW_LEADS,
  SEED_PREVIEW_ORDERS,
} from '../data/seedCatalog';
import { OperationType, PRIMARY_ADMIN_EMAIL, db, handleFirestoreError } from '../firebase';
import type {
  BlogPost,
  Lead,
  LeadStatus,
  Order,
  Product,
  SocialPlatform,
  UserPublic,
} from '../types';
import { AnalyticsReportingPanel } from './AnalyticsReportingPanel';

interface AnalyticsDashboardViewProps {
  products: Product[];
  posts: BlogPost[];
  onOpenLeadsWithPlatform: (platform?: SocialPlatform) => void;
}

interface PayFastOrderFeedItem {
  orderId: string;
  buyerFirstName: string;
  itemTitles: string[];
  totalUsd: number;
  status: 'Pending' | 'Completed' | 'Cancelled' | 'Failed';
  createdAt: string;
}

export function AnalyticsDashboardView({
  products,
  posts,
  onOpenLeadsWithPlatform,
}: AnalyticsDashboardViewProps) {
  const { user, authReady, isAdmin, signIn } = useFirebase();

  const [cloudLeads, setCloudLeads] = useState<Lead[]>([]);
  const [cloudOrders, setCloudOrders] = useState<Order[]>([]);
  const [recentMembers, setRecentMembers] = useState<UserPublic[]>(SEED_PREVIEW_JOINERS);
  const [payfastOrders, setPayfastOrders] = useState<Order[]>([]);

  const uid = user?.uid;
  const emailVerified = user?.emailVerified ?? false;

  useEffect(() => {
    void fetch('/api/payfast/orders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { orders?: PayFastOrderFeedItem[] } | null) => {
        if (!data?.orders) return;
        const completed: Order[] = data.orders
          .filter((item) => item.status === 'Completed')
          .map((item) => ({
            id: item.orderId,
            userId: 'payfast',
            customerName: item.buyerFirstName,
            totalAmount: Number(item.totalUsd || 0),
            itemTitles: item.itemTitles,
            status: 'Completed',
            createdAtIso: item.createdAt,
          }));
        setPayfastOrders(completed);
      })
      .catch(() => {
        setPayfastOrders([]);
      });
  }, []);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;

    const q = isAdmin
      ? query(collection(db, 'leads'), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, 'leads'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50),
        );

    return onSnapshot(
      q,
      (snapshot) => {
        const rows: Lead[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toDate?: () => Date } | undefined;
          return {
            id: d.id,
            name: String(data.name ?? ''),
            phone: String(data.phone ?? ''),
            email: String(data.email ?? ''),
            socialPlatform: (data.socialPlatform as SocialPlatform) || 'Instagram',
            status: (data.status as LeadStatus) || 'New',
            notes: data.notes ? String(data.notes) : '',
            ownerId: String(data.ownerId ?? ''),
            createdAt: data.createdAt,
            createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
          };
        });
        setCloudLeads(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'leads');
      },
    );
  }, [authReady, uid, emailVerified, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !isAdmin) return;
    const q = query(collection(db, 'users_public'), orderBy('joinedAt', 'desc'), limit(25));
    return onSnapshot(
      q,
      (snapshot) => {
        const members: UserPublic[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.joinedAt as { toDate?: () => Date } | undefined;
          return {
            uid: d.id,
            displayName: String(data.displayName ?? 'Member'),
            roleTitle: data.roleTitle ? String(data.roleTitle) : 'Reader',
            joinedAt: data.joinedAt,
            joinedAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
          };
        });
        setRecentMembers(members.length > 0 ? members : SEED_PREVIEW_JOINERS);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users_public');
      },
    );
  }, [authReady, uid, emailVerified, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setCloudOrders([]);
      return;
    }
    const q = isAdmin
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, 'orders'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50),
        );
    return onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toDate?: () => Date } | undefined;
          return {
            id: d.id,
            userId: String(data.userId ?? ''),
            customerName: String(data.customerName ?? ''),
            totalAmount: Number(data.totalAmount ?? 0),
            itemTitles: Array.isArray(data.itemTitles) ? (data.itemTitles as string[]) : [],
            status: (data.status as 'Completed' | 'Refunded') || 'Completed',
            createdAt: data.createdAt,
            createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
          };
        });
        setCloudOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      },
    );
  }, [authReady, uid, emailVerified, isAdmin]);

  const activeLeads = user && emailVerified ? cloudLeads : SEED_PREVIEW_LEADS;

  const mergedOrders = useMemo(() => {
    const base = user && emailVerified ? cloudOrders : SEED_PREVIEW_ORDERS;
    if (payfastOrders.length === 0) return base;
    const seenIds = new Set(base.map((o) => o.id));
    const uniquePayFast = payfastOrders.filter((p) => !seenIds.has(p.id));
    return [...uniquePayFast, ...base];
  }, [user, emailVerified, cloudOrders, payfastOrders]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-stone-500">
            Jason Digital Media · Executive Analytics & Reporting
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900">
            Storefront, PayFast & Lead Analytics
          </h1>
          <p className="text-sm text-stone-600">
            Monitor conversion rates, social platform attribution, PayFast ZAR settlements, and downloadable reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenLeadsWithPlatform(undefined)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-900 rounded-lg hover:bg-stone-100 btn-interactive whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          Open Database Development
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {!user && (
        <div className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-stone-900">
              Preview Analytics Dataset Active
            </p>
            <p className="text-xs text-stone-600">
              Sign in with Google ({PRIMARY_ADMIN_EMAIL} for full admin privileges) to inspect live Firebase Cloud revenue, leads, and member sign-up reports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signIn()}
            className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 btn-interactive whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      )}

      <AnalyticsReportingPanel
        leads={activeLeads}
        orders={mergedOrders}
        products={products}
        posts={posts}
        members={recentMembers}
        onFilterByPlatform={(platform) => onOpenLeadsWithPlatform(platform)}
      />
    </div>
  );
}
