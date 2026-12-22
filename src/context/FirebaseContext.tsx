import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ADMIN_EMAILS,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import type { UserProfile } from '../types';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  profile: UserProfile | null;
  refreshProfile: () => Promise<void>;
  signIn: () => Promise<void>;
  logout: () => Promise<void>;
  authError: string | null;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserRecords = async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;
    const userRef = doc(db, 'users', uid);
    const publicRef = doc(db, 'users_public', uid);
    const adminRef = doc(db, 'admins', uid);

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const newProfile: UserProfile = {
          uid,
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
          email: firebaseUser.email || '',
          phone: '',
          company: '',
          roleTitle: ADMIN_EMAILS.includes((firebaseUser.email || '').toLowerCase())
            ? 'Studio Database Admin'
            : 'Reader & Creator',
          bio: '',
          photoURL: firebaseUser.photoURL || '',
          newsletterOptIn: true,
          chatAlerts: true,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        await setDoc(publicRef, {
          uid,
          displayName: newProfile.displayName,
          roleTitle: newProfile.roleTitle,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile(newProfile);
      }

      const adminSnap = await getDoc(adminRef);
      setIsAdminDoc(adminSnap.exists());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await syncUserRecords(firebaseUser);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setIsAdminDoc(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isAdmin = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    const email = (user.email || '').toLowerCase();
    return ADMIN_EMAILS.includes(email) || isAdminDoc;
  }, [user, isAdminDoc]);

  const signIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOutUser();
  };

  const refreshProfile = async () => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        profile,
        refreshProfile,
        signIn,
        logout,
        authError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
