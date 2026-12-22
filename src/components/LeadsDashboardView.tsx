import {
  Download,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useFirebase } from '../context/FirebaseContext';
import {
  SEED_POSTS,
  SEED_PREVIEW_JOINERS,
  SEED_PREVIEW_LEADS,
  SEED_PREVIEW_ORDERS,
  SEED_PRODUCTS,
} from '../data/seedCatalog';
import { OperationType, PRIMARY_ADMIN_EMAIL, db, handleFirestoreError } from '../firebase';
import type {
  BlogPost,
  BlogTopic,
  ChatMessage,
  ChatThread,
  Lead,
  LeadStatus,
  Order,
  Product,
  ProductCategory,
  SocialPlatform,
  UserPublic,
} from '../types';
import { AnalyticsReportingPanel } from './AnalyticsReportingPanel';
import {
  computeLeadMetrics,
  filterLeads,
  formatCurrency,
  formatLeadsCsv,
} from '../utils/crmLogic';
import {
  BLUEPRINT_LIMITS,
  LEAD_STATUSES,
  SOCIAL_PLATFORMS,
  sanitizeText,
  validateLeadInput,
} from '../utils/validation';

interface LeadsDashboardViewProps {
  products: Product[];
  posts: BlogPost[];
  initialPlatformFilter?: SocialPlatform | 'All';
  onProductsChanged: () => void;
  onPostsChanged: () => void;
}

type AdminSection = 'leads' | 'analytics' | 'joined' | 'products' | 'posts' | 'chat';

export function LeadsDashboardView({
  products,
  posts,
  initialPlatformFilter = 'All',
  onProductsChanged,
  onPostsChanged,
}: LeadsDashboardViewProps) {
  const { user, authReady, isAdmin, signIn } = useFirebase();

  const [section, setSection] = useState<AdminSection>('leads');
  const [cloudLeads, setCloudLeads] = useState<Lead[]>([]);
  const [localLeads, setLocalLeads] = useState<Lead[]>(SEED_PREVIEW_LEADS);
  const [recentMembers, setRecentMembers] = useState<UserPublic[]>(SEED_PREVIEW_JOINERS);
  const [cloudOrders, setCloudOrders] = useState<Order[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'All'>('All');
  const [platformFilter, setPlatformFilter] = useState<SocialPlatform | 'All'>(
    initialPlatformFilter,
  );

  useEffect(() => {
    setPlatformFilter(initialPlatformFilter);
    if (initialPlatformFilter !== 'All') {
      setSection('leads');
    }
  }, [initialPlatformFilter]);

  // Add Lead form state
  const [showAddLead, setShowAddLead] = useState(false);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPlatform, setLeadPlatform] = useState<SocialPlatform>('Instagram');
  const [leadStatus, setLeadStatus] = useState<LeadStatus>('New');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadErrors, setLeadErrors] = useState<string[]>([]);
  const [savingLead, setSavingLead] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Admin Product form state
  const [prodTitle, setProdTitle] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Ebooks');
  const [prodPrice, setProdPrice] = useState('45');
  const [prodFormat, setProdFormat] = useState('PDF · ePub');
  const [prodPages, setProdPages] = useState('120 Pages');
  const [prodSummary, setProdSummary] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Admin Post form state
  const [postTitle, setPostTitle] = useState('');
  const [postTopic, setPostTopic] = useState<BlogTopic>('Digital Publishing');
  const [postReadTime, setPostReadTime] = useState('5 min read');
  const [postExcerpt, setPostExcerpt] = useState('');
  const [postContent, setPostContent] = useState('');
  const [savingPost, setSavingPost] = useState(false);

  // Admin Live Chat Inbox state
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [adminReply, setAdminReply] = useState('');

  const uid = user?.uid;
  const emailVerified = user?.emailVerified ?? false;

  // Subscribe to Leads in Firestore when signed in
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;

    setLoadingLeads(true);
    const path = 'leads';
    const q = isAdmin
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, path),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50),
        );

    const unsubscribe = onSnapshot(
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
            updatedAt: data.updatedAt,
            createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
          };
        });
        setCloudLeads(rows);
        setLoadingLeads(false);
      },
      (error) => {
        setLoadingLeads(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  // Subscribe to Who Just Joined (users_public) for Admin
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !isAdmin) return;
    const path = 'users_public';
    const q = query(collection(db, path), orderBy('joinedAt', 'desc'), limit(25));
    const unsubscribe = onSnapshot(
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
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  // Subscribe to Live Chat threads for Admin
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !isAdmin) return;
    const path = 'chatThreads';
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(30));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ChatThread[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId ?? d.id),
            userName: String(data.userName ?? 'Visitor'),
            status: (data.status as 'Open' | 'Resolved') || 'Open',
            lastMessage: String(data.lastMessage ?? ''),
          };
        });
        setChatThreads(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  // Subscribe to selected thread messages for Admin
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !isAdmin || !selectedThreadId) {
      setThreadMessages([]);
      return;
    }
    const path = `chatThreads/${selectedThreadId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const msgs: ChatMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            threadId: String(data.threadId ?? selectedThreadId),
            senderId: String(data.senderId ?? ''),
            senderName: String(data.senderName ?? 'User'),
            senderRole: (data.senderRole as 'customer' | 'admin') || 'customer',
            text: String(data.text ?? ''),
          };
        });
        setThreadMessages(msgs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin, selectedThreadId]);

  // Subscribe to Orders in Firestore when signed in (for Analytics & Revenue Reporting)
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setCloudOrders([]);
      return;
    }
    const path = 'orders';
    const q = isAdmin
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, path),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50),
        );
    const unsubscribe = onSnapshot(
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
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  const activeLeads = user && emailVerified ? cloudLeads : localLeads;
  const activeOrders = user && emailVerified ? cloudOrders : SEED_PREVIEW_ORDERS;

  const metrics = useMemo(
    () => computeLeadMetrics(activeLeads, recentMembers),
    [activeLeads, recentMembers],
  );

  const filteredLeads = useMemo(
    () => filterLeads(activeLeads, searchQuery, statusFilter, platformFilter),
    [activeLeads, searchQuery, statusFilter, platformFilter],
  );

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateLeadInput({
      name: leadName,
      phone: leadPhone,
      email: leadEmail,
      socialPlatform: leadPlatform,
      status: leadStatus,
      notes: leadNotes,
    });
    if (!validation.valid) {
      setLeadErrors(validation.errors);
      return;
    }

    setLeadErrors([]);
    setSavingLead(true);
    const sanitizedName = sanitizeText(leadName, BLUEPRINT_LIMITS.NAME_MAX);
    const sanitizedPhone = sanitizeText(leadPhone, BLUEPRINT_LIMITS.PHONE_MAX);
    const sanitizedEmail = sanitizeText(leadEmail, BLUEPRINT_LIMITS.EMAIL_MAX);
    const sanitizedNotes = sanitizeText(leadNotes, BLUEPRINT_LIMITS.NOTES_MAX);

    try {
      if (user && emailVerified) {
        await addDoc(collection(db, 'leads'), {
          name: sanitizedName,
          phone: sanitizedPhone,
          email: sanitizedEmail,
          socialPlatform: leadPlatform,
          status: leadStatus,
          notes: sanitizedNotes,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedbackMessage(`Saved "${sanitizedName}" to Firebase Cloud.`);
      } else {
        const previewLead: Lead = {
          id: `local-${Date.now()}`,
          name: sanitizedName,
          phone: sanitizedPhone,
          email: sanitizedEmail,
          socialPlatform: leadPlatform,
          status: leadStatus,
          notes: sanitizedNotes,
          ownerId: 'preview',
          createdAtIso: new Date().toISOString(),
        };
        setLocalLeads((prev) => [previewLead, ...prev]);
        setFeedbackMessage(
          `Added "${sanitizedName}" in local preview. Sign in with Google to save permanently to Firebase Cloud.`,
        );
      }

      setLeadName('');
      setLeadPhone('');
      setLeadEmail('');
      setLeadNotes('');
      setLeadStatus('New');
      setShowAddLead(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'leads');
    } finally {
      setSavingLead(false);
    }
  };

  const handleUpdateLeadStatus = async (lead: Lead, nextStatus: LeadStatus) => {
    if (lead.status === nextStatus) return;
    if (user && emailVerified && isAdmin) {
      try {
        await updateDoc(doc(db, 'leads', lead.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        setFeedbackMessage(`Updated ${lead.name} status to ${nextStatus}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `leads/${lead.id}`);
      }
    } else if (!user) {
      setLocalLeads((prev) =>
        prev.map((item) => (item.id === lead.id ? { ...item, status: nextStatus } : item)),
      );
    }
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (user && emailVerified) {
      try {
        await deleteDoc(doc(db, 'leads', lead.id));
        setFeedbackMessage(`Removed lead "${lead.name}".`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `leads/${lead.id}`);
      }
    } else {
      setLocalLeads((prev) => prev.filter((item) => item.id !== lead.id));
    }
  };

  const handleExportCsv = () => {
    const csv = formatLeadsCsv(filteredLeads);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jason-digital-media-leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    const priceNum = Number(prodPrice);
    if (!prodTitle.trim() || Number.isNaN(priceNum) || priceNum < 0) return;

    setSavingProduct(true);
    try {
      await addDoc(collection(db, 'products'), {
        title: sanitizeText(prodTitle, BLUEPRINT_LIMITS.TITLE_MAX),
        category: prodCategory,
        price: priceNum,
        formatSpec: sanitizeText(prodFormat, 80) || 'PDF',
        pagesOrItems: sanitizeText(prodPages, 60) || '100 Pages',
        summary: sanitizeText(prodSummary || prodTitle, BLUEPRINT_LIMITS.SUMMARY_MAX),
        description: sanitizeText(prodSummary || prodTitle, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        imageUrl: '/src/assets/images/product_ebook_systems_1797954732378.jpg',
        highlights: ['Instant digital download', 'Commercial usage license'],
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProdTitle('');
      setProdSummary('');
      setFeedbackMessage('Published new digital product to Firestore.');
      onProductsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'products');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSeedProductsToCloud = async () => {
    if (!user || !isAdmin) return;
    setSavingProduct(true);
    try {
      for (const item of SEED_PRODUCTS) {
        await setDoc(doc(db, 'products', item.id), {
          title: item.title,
          category: item.category,
          price: item.price,
          formatSpec: item.formatSpec,
          pagesOrItems: item.pagesOrItems,
          summary: item.summary,
          description: item.description,
          imageUrl: item.imageUrl,
          highlights: item.highlights,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedbackMessage('Synced 6 catalog products to Firebase Cloud.');
      onProductsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'products', productId));
      setFeedbackMessage('Removed product from Firebase Cloud.');
      onProductsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin || !postTitle.trim() || !postContent.trim()) return;
    setSavingPost(true);
    try {
      await addDoc(collection(db, 'posts'), {
        title: sanitizeText(postTitle, BLUEPRINT_LIMITS.POST_TITLE_MAX),
        topic: postTopic,
        authorName: user.displayName || 'Howard Magan',
        readTime: sanitizeText(postReadTime, 30) || '5 min read',
        excerpt: sanitizeText(postExcerpt || postContent.slice(0, 180), BLUEPRINT_LIMITS.SUMMARY_MAX),
        content: sanitizeText(postContent, BLUEPRINT_LIMITS.CONTENT_MAX),
        imageUrl: '/src/assets/images/blog_creator_economy_1797954733797.jpg',
        publishedDate: new Date().toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        }),
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPostTitle('');
      setPostExcerpt('');
      setPostContent('');
      setFeedbackMessage('Published article to Firebase Cloud.');
      onPostsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setSavingPost(false);
    }
  };

  const handleSeedPostsToCloud = async () => {
    if (!user || !isAdmin) return;
    setSavingPost(true);
    try {
      for (const p of SEED_POSTS) {
        await setDoc(doc(db, 'posts', p.id), {
          title: p.title,
          topic: p.topic,
          authorName: p.authorName,
          readTime: p.readTime,
          excerpt: p.excerpt,
          content: p.content,
          imageUrl: p.imageUrl,
          publishedDate: p.publishedDate,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedbackMessage('Synced blog articles to Firebase Cloud.');
      onPostsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'posts');
    } finally {
      setSavingPost(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'posts', postId));
      setFeedbackMessage('Removed article from Firebase Cloud.');
      onPostsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin || !selectedThreadId || !adminReply.trim()) return;
    const text = sanitizeText(adminReply, BLUEPRINT_LIMITS.MESSAGE_MAX);
    try {
      await addDoc(collection(db, `chatThreads/${selectedThreadId}/messages`), {
        threadId: selectedThreadId,
        senderId: user.uid,
        senderName: user.displayName || PRIMARY_ADMIN_EMAIL,
        senderRole: 'admin',
        text,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chatThreads', selectedThreadId), {
        lastMessage: text.slice(0, 480),
        updatedAt: serverTimestamp(),
      });
      setAdminReply('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatThreads/${selectedThreadId}/messages`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Header & Admin Context */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-stone-500">
            Firebase Cloud Database · Admin: {PRIMARY_ADMIN_EMAIL}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900">
            Database Development
          </h1>
          <p className="text-sm text-stone-600">
            Track inbound leads, social acquisition channels, new member sign-ups, and storefront records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddLead((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Lead
          </button>
        </div>
      </div>

      {/* Auth Status Banner */}
      {!user ? (
        <div className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-stone-900">
              Preview Workspace Active
            </p>
            <p className="text-xs text-stone-600">
              Sign in with Google ({PRIMARY_ADMIN_EMAIL} for full admin privileges) to persist every lead, member, and catalog record to Firebase Cloud.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signIn()}
            className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      ) : !isAdmin ? (
        <div className="bg-white border border-stone-200 rounded-xl p-4 text-xs text-stone-700">
          Signed in as <span className="font-semibold">{user.email}</span>. You can add and view leads you submit. Full multi-user database management is reserved for admin <span className="font-semibold">{PRIMARY_ADMIN_EMAIL}</span>.
        </div>
      ) : null}

      {feedbackMessage && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-4"
        >
          <span>{feedbackMessage}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Total Leads</p>
          <p
            data-testid="kpi-total-leads"
            className="font-mono text-3xl font-semibold text-stone-900 tabular-nums"
          >
            {metrics.totalLeads}
          </p>
          <p className="text-xs text-stone-500">All recorded prospects</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">New Leads</p>
          <p
            data-testid="kpi-new-leads"
            className="font-mono text-3xl font-semibold text-stone-900 tabular-nums"
          >
            {metrics.newLeads}
          </p>
          <p className="text-xs text-amber-700 font-medium">Awaiting first outreach</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Contacted Leads</p>
          <p
            data-testid="kpi-contacted-leads"
            className="font-mono text-3xl font-semibold text-stone-900 tabular-nums"
          >
            {metrics.contactedLeads}
          </p>
          <p className="text-xs text-emerald-700 font-medium">Active follow-up</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Who Just Joined</p>
          <p
            data-testid="kpi-just-joined"
            className="font-mono text-3xl font-semibold text-stone-900 tabular-nums"
          >
            {metrics.whoJustJoinedCount}
          </p>
          <p className="text-xs text-stone-500">Recent registered accounts</p>
        </div>
      </div>

      {/* Add Lead Form */}
      {showAddLead && (
        <section
          aria-label="Add New Lead Form"
          className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-stone-900">
                Add New Lead
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Record prospect contact information, social discovery platform, and pipeline status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddLead(false)}
              className="text-xs font-medium text-stone-600 hover:text-stone-900"
            >
              Cancel
            </button>
          </div>

          {leadErrors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-xs text-red-800 space-y-1">
              {leadErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          <form onSubmit={(e) => void handleAddLead(e)} className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label htmlFor="lead-name" className="block text-xs font-medium text-stone-700">
                Full Name
              </label>
              <input
                id="lead-name"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="e.g. Jordan Mercer"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-phone" className="block text-xs font-medium text-stone-700">
                Phone Number
              </label>
              <input
                id="lead-phone"
                type="tel"
                required
                maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                placeholder="e.g. +1 415 555 0190"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-email" className="block text-xs font-medium text-stone-700">
                Email Address
              </label>
              <input
                id="lead-email"
                type="email"
                required
                maxLength={BLUEPRINT_LIMITS.EMAIL_MAX}
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="e.g. jordan@agency.com"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-platform" className="block text-xs font-medium text-stone-700">
                Social Platform Found Us
              </label>
              <select
                id="lead-platform"
                value={leadPlatform}
                onChange={(e) => setLeadPlatform(e.target.value as SocialPlatform)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              >
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-status" className="block text-xs font-medium text-stone-700">
                Lead Status
              </label>
              <select
                id="lead-status"
                value={leadStatus}
                onChange={(e) => setLeadStatus(e.target.value as LeadStatus)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lead-notes" className="block text-xs font-medium text-stone-700">
                Inquiry Notes (Optional)
              </label>
              <input
                id="lead-notes"
                type="text"
                maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                placeholder="Product interest or context"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={savingLead}
                className="px-5 py-2.5 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-colors"
              >
                {savingLead ? 'Saving Lead...' : 'Save Lead Record'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Database Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Database management sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg"
      >
        {(
          [
            { id: 'leads', label: 'Leads Pipeline' },
            { id: 'analytics', label: 'Analytics & Reports' },
            { id: 'joined', label: 'Who Just Joined' },
            { id: 'products', label: 'Products Database' },
            { id: 'posts', label: 'Blog Database' },
            { id: 'chat', label: 'Live Chat Inbox' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={section === tab.id}
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              section === tab.id
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Section 1: Leads Pipeline */}
      {section === 'leads' && (
        <div className="space-y-5">
          {/* Search Bar & Filters */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search leads by name, email, phone, or platform..."
                aria-label="Search leads"
                className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter leads by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as LeadStatus | 'All')}
                className="px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-lg text-stone-800"
              >
                <option value="All">All Statuses</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter leads by social platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value as SocialPlatform | 'All')}
                className="px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-lg text-stone-800"
              >
                <option value="All">All Social Platforms</option>
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Leads Table */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                    <th className="py-3 px-4">Lead Name</th>
                    <th className="py-3 px-4">Email & Phone</th>
                    <th className="py-3 px-4">Social Platform</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {loadingLeads ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-stone-500 text-xs">
                        Loading leads from Firebase Cloud...
                      </td>
                    </tr>
                  ) : filteredLeads.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center space-y-2">
                        <p className="text-sm font-medium text-stone-900">No leads found</p>
                        <p className="text-xs text-stone-500">
                          Adjust your search filters or click Add Lead to log a new prospect.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredLeads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-stone-50/80 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-stone-900">{lead.name}</p>
                          {lead.notes && (
                            <p className="text-xs text-stone-500 mt-0.5 max-w-xs truncate">
                              {lead.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <p className="text-stone-800">{lead.email}</p>
                          <p className="text-xs font-mono text-stone-500 tabular-nums mt-0.5">
                            {lead.phone}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top text-stone-700">
                          {lead.socialPlatform}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          {isAdmin || !user ? (
                            <select
                              aria-label={`Change status for ${lead.name}`}
                              value={lead.status}
                              onChange={(e) =>
                                void handleUpdateLeadStatus(lead, e.target.value as LeadStatus)
                              }
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
                                lead.status === 'New'
                                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                                  : lead.status === 'Contacted'
                                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                                    : lead.status === 'Converted'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : 'border-stone-300 bg-stone-100 text-stone-800'
                              }`}
                            >
                              {LEAD_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs font-medium text-stone-700">{lead.status}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top text-right">
                          <button
                            type="button"
                            aria-label={`Delete lead ${lead.name}`}
                            onClick={() => void handleDeleteLead(lead)}
                            className="p-1.5 text-stone-400 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Section: Analytics & Reports */}
      {section === 'analytics' && (
        <AnalyticsReportingPanel
          leads={activeLeads}
          orders={activeOrders}
          products={products}
          posts={posts}
          members={recentMembers}
          onFilterByPlatform={(platform) => {
            setPlatformFilter(platform);
            setSection('leads');
          }}
        />
      )}

      {/* Section 2: Who Just Joined */}
      {section === 'joined' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-stone-600" />
                <h2 className="font-display text-xl font-semibold text-stone-900">
                  Newest Member Accounts
                </h2>
              </div>
              <span className="text-xs font-mono text-stone-500 tabular-nums">
                {recentMembers.length} members
              </span>
            </div>

            <div className="divide-y divide-stone-100">
              {recentMembers.map((member) => (
                <div key={member.uid} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">{member.displayName}</p>
                    <p className="text-xs text-stone-500">{member.roleTitle || 'Member'}</p>
                  </div>
                  <span className="text-xs font-mono text-stone-500 tabular-nums">
                    {member.joinedAtIso
                      ? new Date(member.joinedAtIso).toLocaleDateString()
                      : 'Recent'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-stone-600" />
                <h2 className="font-display text-xl font-semibold text-stone-900">
                  Latest Social Leads
                </h2>
              </div>
              <span className="text-xs font-mono text-stone-500 tabular-nums">
                {activeLeads.length} total
              </span>
            </div>

            <div className="divide-y divide-stone-100">
              {activeLeads.slice(0, 6).map((lead) => (
                <div key={lead.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">{lead.name}</p>
                    <p className="text-xs text-stone-500">
                      Found via {lead.socialPlatform} · {lead.status}
                    </p>
                  </div>
                  <span className="text-xs text-stone-500 font-mono tabular-nums">
                    {lead.email}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Products Database (Admin) */}
      {section === 'products' && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-stone-900">
                  Store Catalog Manager
                </h2>
                <p className="text-xs text-stone-600">
                  Admin ({PRIMARY_ADMIN_EMAIL}) can publish or remove digital products in Firestore.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={() => void handleSeedProductsToCloud()}
                  className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-100"
                >
                  Sync Default Catalog to Cloud
                </button>
              )}
            </div>

            {isAdmin ? (
              <form
                onSubmit={(e) => void handleCreateProduct(e)}
                className="grid grid-cols-1 md:grid-cols-3 gap-4"
              >
                <input
                  type="text"
                  required
                  placeholder="Product Title (e.g. Q1 Creator Playbook)"
                  value={prodTitle}
                  onChange={(e) => setProdTitle(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                  className="px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  <option value="Ebooks">Ebooks</option>
                  <option value="Templates">Templates</option>
                  <option value="PDFs">PDFs</option>
                  <option value="Bundles">Bundles</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  placeholder="Price USD"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Format (e.g. PDF · Notion)"
                  value={prodFormat}
                  onChange={(e) => setProdFormat(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Pages / Modules"
                  value={prodPages}
                  onChange={(e) => setProdPages(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Short summary"
                  value={prodSummary}
                  onChange={(e) => setProdSummary(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <div className="md:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800"
                  >
                    {savingProduct ? 'Publishing...' : 'Publish Product to Cloud'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-xs text-stone-500">
                Sign in as {PRIMARY_ADMIN_EMAIL} to add or delete cloud products.
              </p>
            )}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
            {products.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-stone-900">{item.title}</p>
                  <p className="text-xs text-stone-500">
                    {item.category} · {item.formatSpec} · {item.pagesOrItems}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono text-sm font-medium text-stone-900 tabular-nums">
                    {formatCurrency(item.price)}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => void handleDeleteProduct(item.id)}
                      className="p-1.5 text-stone-400 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 4: Blog Database (Admin) */}
      {section === 'posts' && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-stone-900">
                  Blog Articles Manager
                </h2>
                <p className="text-xs text-stone-600">
                  Publish editorial essays directly to Firebase Cloud.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={savingPost}
                  onClick={() => void handleSeedPostsToCloud()}
                  className="px-4 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-100"
                >
                  Sync Default Articles to Cloud
                </button>
              )}
            </div>

            {isAdmin ? (
              <form
                onSubmit={(e) => void handleCreatePost(e)}
                className="grid grid-cols-1 md:grid-cols-3 gap-4"
              >
                <input
                  type="text"
                  required
                  placeholder="Article Headline"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  className="md:col-span-2 px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <select
                  value={postTopic}
                  onChange={(e) => setPostTopic(e.target.value as BlogTopic)}
                  className="px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  <option value="Digital Publishing">Digital Publishing</option>
                  <option value="Design Systems">Design Systems</option>
                  <option value="Creator Growth">Creator Growth</option>
                  <option value="Workflows">Workflows</option>
                </select>
                <input
                  type="text"
                  placeholder="Read time (e.g. 5 min read)"
                  value={postReadTime}
                  onChange={(e) => setPostReadTime(e.target.value)}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Short excerpt"
                  value={postExcerpt}
                  onChange={(e) => setPostExcerpt(e.target.value)}
                  className="md:col-span-2 px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <textarea
                  rows={4}
                  required
                  placeholder="Article body content..."
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  className="md:col-span-3 px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <div className="md:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPost}
                    className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800"
                  >
                    {savingPost ? 'Publishing...' : 'Publish Article to Cloud'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-xs text-stone-500">
                Sign in as {PRIMARY_ADMIN_EMAIL} to publish or delete journal essays.
              </p>
            )}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
            {posts.map((post) => (
              <div key={post.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-stone-900">{post.title}</p>
                  <p className="text-xs text-stone-500">
                    {post.topic} · {post.authorName} · {post.publishedDate}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    aria-label={`Delete ${post.title}`}
                    onClick={() => void handleDeletePost(post.id)}
                    className="p-1.5 text-stone-400 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 5: Admin Live Chat Inbox */}
      {section === 'chat' && (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[420px]">
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-stone-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-stone-700 pb-2 border-b border-stone-100">
              Customer Threads
            </p>
            {!isAdmin ? (
              <p className="text-xs text-stone-500 pt-4">
                Admin authentication ({PRIMARY_ADMIN_EMAIL}) is required to inspect customer live chat threads.
              </p>
            ) : chatThreads.length === 0 ? (
              <p className="text-xs text-stone-500 pt-4">
                No customer chat threads yet. Conversations initiated from Live Chat appear here in real time.
              </p>
            ) : (
              chatThreads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedThreadId(t.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    selectedThreadId === t.id
                      ? 'border-stone-900 bg-stone-50'
                      : 'border-transparent hover:bg-stone-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-stone-900">{t.userName}</p>
                  <p className="text-xs text-stone-500 truncate mt-0.5">{t.lastMessage}</p>
                </button>
              ))
            )}
          </div>

          <div className="md:col-span-8 flex flex-col justify-between p-5">
            {!selectedThreadId ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-stone-500 space-y-2">
                <MessageSquare className="w-6 h-6 text-stone-400" />
                <p className="text-xs">Select a customer thread to view messages and reply live.</p>
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto max-h-80 pr-1">
                  {threadMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg max-w-[80%] text-sm ${
                        msg.senderRole === 'admin'
                          ? 'ml-auto bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-900'
                      }`}
                    >
                      <p className="text-[11px] opacity-75 mb-1">{msg.senderName}</p>
                      <p>{msg.text}</p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => void handleSendAdminReply(e)}
                  className="pt-4 mt-4 border-t border-stone-200 flex gap-2"
                >
                  <input
                    type="text"
                    value={adminReply}
                    onChange={(e) => setAdminReply(e.target.value)}
                    placeholder="Reply to customer..."
                    className="flex-1 px-3 py-2 text-sm border border-stone-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
