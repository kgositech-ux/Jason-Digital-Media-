import { ArrowLeft, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BlogPost, BlogTopic } from '../types';
import { filterPosts } from '../utils/crmLogic';

interface BlogViewProps {
  posts: BlogPost[];
  onOpenChat: () => void;
}

const TOPICS: (BlogTopic | 'All')[] = [
  'All',
  'Digital Publishing',
  'Design Systems',
  'Creator Growth',
  'Workflows',
];

export function BlogView({ posts, onOpenChat }: BlogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<BlogTopic | 'All'>('All');
  const [activePost, setActivePost] = useState<BlogPost | null>(null);

  const filteredPosts = useMemo(
    () => filterPosts(posts, searchQuery, selectedTopic),
    [posts, searchQuery, selectedTopic],
  );

  if (activePost) {
    return (
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <button
          type="button"
          onClick={() => setActivePost(null)}
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Blog
        </button>

        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
            <span>{activePost.topic}</span>
            <span aria-hidden="true">·</span>
            <span>{activePost.publishedDate}</span>
            <span aria-hidden="true">·</span>
            <span>{activePost.readTime}</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900 leading-tight">
            {activePost.title}
          </h1>
          <p className="text-sm font-medium text-stone-700">By {activePost.authorName}</p>
        </header>

        <div className="aspect-[16/9] w-full rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
          <img
            src={activePost.imageUrl}
            alt={activePost.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-5 text-base text-stone-800 leading-[1.75] max-w-[68ch]">
          {activePost.content.split('\n\n').map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>

        <div className="pt-8 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-stone-900">Have questions about this topic?</p>
            <p className="text-xs text-stone-600">
              Message the Jason Digital Media team directly in Live Chat.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenChat}
            className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
          >
            Open Live Chat
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 pb-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-stone-500">Jason Digital Media · Editorial</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900">
            Blog
          </h1>
          <p className="text-sm text-stone-600 max-w-xl">
            Essays on digital publishing, typographic systems, creator monetization, and inbound lead growth.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search blog articles..."
            aria-label="Search blog articles"
            className="w-full sm:w-72 pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-900"
          />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter blog by topic"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg"
      >
        {TOPICS.map((topic) => {
          const active = selectedTopic === topic;
          return (
            <button
              key={topic}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSelectedTopic(topic)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {topic}
            </button>
          );
        })}
      </div>

      {filteredPosts.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-base font-medium text-stone-900">No articles matched your query</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedTopic('All');
            }}
            className="px-4 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg"
          >
            Show All Articles
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {filteredPosts.map((post) => (
            <article
              key={post.id}
              className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setActivePost(post)}
                aria-label={`Read ${post.title}`}
                className="aspect-[16/10] w-full bg-stone-100 overflow-hidden block text-left"
              >
                <img
                  src={post.imageUrl}
                  alt={post.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </button>

              <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span>{post.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.publishedDate}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.readTime}</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-stone-900 leading-snug">
                    <button
                      type="button"
                      onClick={() => setActivePost(post)}
                      className="text-left hover:underline underline-offset-4"
                    >
                      {post.title}
                    </button>
                  </h2>
                  <p className="text-sm text-stone-600 leading-relaxed">{post.excerpt}</p>
                </div>

                <div className="pt-4 border-t border-stone-100 flex items-center justify-between">
                  <span className="text-xs font-medium text-stone-600">By {post.authorName}</span>
                  <button
                    type="button"
                    onClick={() => setActivePost(post)}
                    className="text-xs font-semibold text-stone-900 hover:underline underline-offset-4"
                  >
                    Read Essay
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
