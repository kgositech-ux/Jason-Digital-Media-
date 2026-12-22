import { LogOut, Package, Save, ShieldCheck, Trash2, User } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useFirebase } from '../context/FirebaseContext';
import { OperationType, PRIMARY_ADMIN_EMAIL, db, handleFirestoreError } from '../firebase';
import type { Order } from '../types';
import { formatCurrency } from '../utils/crmLogic';
import { BLUEPRINT_LIMITS, sanitizeText } from '../utils/validation';

export function AccountView() {
  const { user, authReady, isAdmin, profile, refreshProfile, signIn, logout } = useFirebase();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [bio, setBio] = useState('');
  const [newsletterOptIn, setNewsletterOptIn] = useState(true);
  const [chatAlerts, setChatAlerts] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setCompany(profile.company || '');
      setRoleTitle(profile.roleTitle || '');
      setBio(profile.bio || '');
      setNewsletterOptIn(profile.newsletterOptIn ?? true);
      setChatAlerts(profile.chatAlerts ?? true);
    }
  }, [profile]);

  const uid = user?.uid;
  const emailVerified = user?.emailVerified ?? false;

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setOrders([]);
      return;
    }
    const path = 'orders';
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toDate?: () => Date } | undefined;
          return {
            id: d.id,
            userId: String(data.userId ?? uid),
            customerName: String(data.customerName ?? ''),
            totalAmount: Number(data.totalAmount ?? 0),
            itemTitles: Array.isArray(data.itemTitles) ? (data.itemTitles as string[]) : [],
            status: (data.status as 'Completed' | 'Refunded') || 'Completed',
            createdAtIso: ts?.toDate ? ts.toDate().toISOString() : undefined,
          };
        });
        setOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;
    const cleanName = sanitizeText(displayName, 100);
    if (!cleanName) return;

    setSaving(true);
    setSavedNotice(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: cleanName,
        phone: sanitizeText(phone, BLUEPRINT_LIMITS.PHONE_MAX),
        company: sanitizeText(company, 100),
        roleTitle: sanitizeText(roleTitle, 100),
        bio: sanitizeText(bio, BLUEPRINT_LIMITS.BIO_MAX),
        newsletterOptIn,
        chatAlerts,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users_public', user.uid), {
        displayName: cleanName,
        roleTitle: sanitizeText(roleTitle, 100),
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      setSavedNotice('Your account settings have been saved to Firebase Cloud.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfileData = async () => {
    if (!user || !user.emailVerified) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteDoc(doc(db, 'users_public', user.uid));
      await logout();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}`);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="w-11 h-11 rounded-xl bg-stone-100 flex items-center justify-center text-stone-700">
            <User className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold text-stone-900">
              Self-Managed Member Account
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed max-w-xl">
              Sign in with Google to manage your Jason Digital Media profile, notification preferences, digital ebook library, and live chat history. Admin privileges are automatically granted to{' '}
              <span className="font-medium text-stone-900">{PRIMARY_ADMIN_EMAIL}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signIn()}
            className="px-6 py-3 text-sm font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <p className="text-xs font-medium text-stone-500">
            Member Account · {user.email}
          </p>
          <h1 className="font-display text-3xl font-semibold text-stone-900 mt-1">
            Account Self-Management
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
              <ShieldCheck className="w-4 h-4" />
              Database Admin
            </span>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-stone-300 bg-white text-stone-800 rounded-lg hover:bg-stone-100"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium"
        >
          {savedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Profile Form */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-display text-xl font-semibold text-stone-900">
            Profile & Preferences
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="acc-name" className="block text-xs font-medium text-stone-700">
                Display Name
              </label>
              <input
                id="acc-name"
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-phone" className="block text-xs font-medium text-stone-700">
                Phone Number
              </label>
              <input
                id="acc-phone"
                type="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 0199"
                className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-company" className="block text-xs font-medium text-stone-700">
                Studio / Organization
              </label>
              <input
                id="acc-company"
                type="text"
                maxLength={100}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-role" className="block text-xs font-medium text-stone-700">
                Role Title
              </label>
              <input
                id="acc-role"
                type="text"
                maxLength={100}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="acc-bio" className="block text-xs font-medium text-stone-700">
              Bio
            </label>
            <textarea
              id="acc-bio"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-stone-100">
            <label className="flex items-center gap-3 text-sm text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newsletterOptIn}
                onChange={(e) => setNewsletterOptIn(e.target.checked)}
                className="w-4 h-4 rounded border-stone-300 text-stone-900"
              />
              Receive weekly Blog essays and new PDF releases
            </label>
            <label className="flex items-center gap-3 text-sm text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={chatAlerts}
                onChange={(e) => setChatAlerts(e.target.checked)}
                className="w-4 h-4 rounded border-stone-300 text-stone-900"
              />
              Enable live chat reply notifications
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={() => void handleDeleteProfileData()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete My Account Data
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Account Settings'}
            </button>
          </div>
        </form>

        {/* Purchased Library / Orders */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 border-b border-stone-200 pb-3">
            <Package className="w-4 h-4 text-stone-600" />
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Digital Orders & Library
            </h2>
          </div>

          {orders.length === 0 ? (
            <p className="text-xs text-stone-500 py-6">
              You have not completed any digital purchases yet. Orders placed from your Bag appear here automatically.
            </p>
          ) : (
            <div className="divide-y divide-stone-100">
              {orders.map((order) => (
                <div key={order.id} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-mono text-xs text-stone-500">
                      #{order.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className="font-mono font-medium text-stone-900 tabular-nums">
                      {formatCurrency(order.totalAmount)}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700">{order.itemTitles.join(', ')}</p>
                  <p className="text-[11px] text-emerald-700 font-medium">{order.status}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
