import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useFirebase } from '../context/FirebaseContext';
import type { AppTab } from '../types';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'store', label: 'Store' },
  { id: 'blog', label: 'Blog' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'dashboard', label: 'Database Development' },
  { id: 'account', label: 'Account' },
];

export function Navbar({ activeTab, onSelectTab }: NavbarProps) {
  const { user, signIn } = useFirebase();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (tab: AppTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#FAF9F6]/70 supports-[backdrop-filter]:bg-[#FAF9F6]/65 backdrop-blur-xl backdrop-saturate-150 border-b border-stone-900/10 shadow-[0_6px_28px_-14px_rgba(28,25,23,0.14)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Geometric Brand Logo + Single-line Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('store')}
          className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
        >
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-stone-900 text-[#FAF9F6] inline-flex items-center justify-center transition-transform duration-200 group-hover:scale-105"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 4.5h9.5a3 3 0 0 1 3 3V19.5H8a3 3 0 0 0-3 3V4.5Z" />
              <path d="M9.5 9h4.5" />
              <path d="M9.5 13h4.5" />
            </svg>
          </span>
          <span className="font-display text-lg sm:text-xl font-semibold tracking-tight text-stone-900">
            Jason Digital Media
          </span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav aria-label="Primary" className="hidden md:flex items-center md:gap-5 lg:gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 ${
                  isActive
                    ? 'border-stone-900 text-stone-900'
                    : 'border-transparent text-stone-600 hover:text-stone-900 hover:border-stone-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => handleNav('account')}
              className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-medium bg-stone-900 text-stone-50 rounded-lg hover:bg-stone-800 btn-interactive whitespace-nowrap shrink-0 max-w-[180px] truncate"
            >
              {user.displayName?.split(' ')[0] || 'My Account'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signIn()}
              className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-medium bg-stone-900 text-stone-50 rounded-lg hover:bg-stone-800 btn-interactive whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-stone-700 hover:bg-stone-200/60 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-stone-900/10 bg-[#FAF9F6]/90 backdrop-blur-xl px-4 py-4 space-y-2">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-stone-200">
            {user ? (
              <button
                type="button"
                onClick={() => handleNav('account')}
                className="w-full px-4 py-2.5 text-sm font-medium bg-stone-900 text-white rounded-lg"
              >
                Account ({user.displayName || user.email})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void signIn();
                }}
                className="w-full px-4 py-2.5 text-sm font-medium bg-stone-900 text-white rounded-lg"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
