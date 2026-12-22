import { MessageSquare, Send, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useFirebase } from '../context/FirebaseContext';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type { ChatMessage } from '../types';
import { BLUEPRINT_LIMITS, sanitizeText } from '../utils/validation';

interface LiveChatDrawerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateToLeads: () => void;
}

const INITIAL_LOCAL_MESSAGES: ChatMessage[] = [
  {
    id: 'welcome-1',
    threadId: 'local',
    senderId: 'studio',
    senderName: 'Jason Digital Media Studio',
    senderRole: 'admin',
    text: 'Welcome to Jason Digital Media. Ask about our ebooks, templates, PDF licenses, or custom studio projects.',
  },
];

export function LiveChatDrawer({
  isOpen,
  onOpenChange,
  onNavigateToLeads,
}: LiveChatDrawerProps) {
  const { user, authReady, signIn } = useFirebase();
  const [cloudMessages, setCloudMessages] = useState<ChatMessage[]>([]);
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(INITIAL_LOCAL_MESSAGES);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const uid = user?.uid;
  const emailVerified = user?.emailVerified ?? false;

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !isOpen) return;

    const threadRef = doc(db, 'chatThreads', uid);
    let unsubscribe = () => {};

    const attach = async () => {
      try {
        const snap = await getDoc(threadRef);
        if (snap.exists()) {
          const path = `chatThreads/${uid}/messages`;
          const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(50));
          unsubscribe = onSnapshot(
            q,
            (snapshot) => {
              const list: ChatMessage[] = snapshot.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  threadId: String(data.threadId ?? uid),
                  senderId: String(data.senderId ?? ''),
                  senderName: String(data.senderName ?? 'User'),
                  senderRole: (data.senderRole as 'customer' | 'admin') || 'customer',
                  text: String(data.text ?? ''),
                };
              });
              setCloudMessages(list);
            },
            (err) => {
              handleFirestoreError(err, OperationType.LIST, path);
            },
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `chatThreads/${uid}`);
      }
    };

    void attach();
    return () => unsubscribe();
  }, [authReady, uid, emailVerified, isOpen]);

  const sendMessage = async (rawText: string) => {
    const text = sanitizeText(rawText, BLUEPRINT_LIMITS.MESSAGE_MAX);
    if (!text) return;

    setSending(true);
    try {
      if (user && emailVerified) {
        const threadRef = doc(db, 'chatThreads', user.uid);
        const snap = await getDoc(threadRef);
        const senderName = user.displayName || user.email || 'Member';

        if (!snap.exists()) {
          await setDoc(threadRef, {
            userId: user.uid,
            userName: senderName,
            status: 'Open',
            lastMessage: text.slice(0, 480),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(threadRef, {
            lastMessage: text.slice(0, 480),
            updatedAt: serverTimestamp(),
          });
        }

        await addDoc(collection(db, `chatThreads/${user.uid}/messages`), {
          threadId: user.uid,
          senderId: user.uid,
          senderName,
          senderRole: 'customer',
          text,
          createdAt: serverTimestamp(),
        });

        // If listener wasn't attached yet because thread was just created, reload via state toggle
        if (!snap.exists()) {
          setCloudMessages((prev) => [
            ...prev,
            {
              id: `pending-${Date.now()}`,
              threadId: user.uid,
              senderId: user.uid,
              senderName,
              senderRole: 'customer',
              text,
            },
          ]);
        }
      } else {
        const userMsg: ChatMessage = {
          id: `local-${Date.now()}`,
          threadId: 'local',
          senderId: 'visitor',
          senderName: 'You',
          senderRole: 'customer',
          text,
        };
        const replyMsg: ChatMessage = {
          id: `reply-${Date.now() + 1}`,
          threadId: 'local',
          senderId: 'studio',
          senderName: 'Jason Digital Media Studio',
          senderRole: 'admin',
          text: 'Thanks for reaching out. Sign in with Google for live Firebase Cloud chat sync, or submit your details in the Database Development tab for a direct callback.',
        };
        setLocalMessages((prev) => [...prev, userMsg, replyMsg]);
      }
      setDraft('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `chatThreads/${user?.uid ?? 'local'}`);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(draft);
  };

  const visibleMessages =
    user && emailVerified
      ? cloudMessages.length > 0
        ? cloudMessages
        : INITIAL_LOCAL_MESSAGES
      : localMessages;

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, visibleMessages.length]);

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open Live Chat"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-stone-900 text-stone-50 rounded-xl shadow-lg hover:bg-stone-800 transition-colors"
        >
          <MessageSquare className="w-4 h-4" />
          Live Chat
        </button>
      )}

      {isOpen && (
        <section
          role="dialog"
          aria-label="Jason Digital Media Live Chat"
          className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] sm:w-96 bg-white border border-stone-200 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[540px]"
        >
          <div className="px-5 py-4 bg-stone-900 text-stone-50 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Jason Digital Media Chat</h2>
              <p className="text-[11px] text-stone-300">
                {user ? 'Synced live with studio inbox' : 'Studio support & product inquiries'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close Live Chat"
              onClick={() => onOpenChange(false)}
              className="p-1.5 rounded-lg text-stone-300 hover:text-white hover:bg-stone-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50 min-h-[260px]">
            {visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3 rounded-xl text-xs leading-relaxed max-w-[85%] ${
                  msg.senderRole === 'customer'
                    ? 'ml-auto bg-stone-900 text-white'
                    : 'bg-white border border-stone-200 text-stone-800'
                }`}
              >
                <p className="font-semibold text-[11px] opacity-75 mb-0.5">{msg.senderName}</p>
                <p>{msg.text}</p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="px-4 py-2.5 bg-white border-t border-stone-100 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void sendMessage('What file formats come with your ebooks and PDFs?')}
              className="px-2.5 py-1 text-[11px] font-medium bg-stone-100 text-stone-700 rounded-md hover:bg-stone-200"
            >
              File Formats
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onNavigateToLeads();
              }}
              className="px-2.5 py-1 text-[11px] font-medium bg-stone-100 text-stone-700 rounded-md hover:bg-stone-200"
            >
              Submit Lead Form
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => void signIn()}
                className="px-2.5 py-1 text-[11px] font-medium bg-stone-100 text-stone-900 rounded-md hover:bg-stone-200"
              >
                Sign in for Cloud Sync
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-3 bg-white border-t border-stone-200 flex gap-2">
            <input
              type="text"
              value={draft}
              maxLength={BLUEPRINT_LIMITS.MESSAGE_MAX}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message..."
              aria-label="Live chat message"
              className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="Send message"
              className="px-3 py-2 bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
