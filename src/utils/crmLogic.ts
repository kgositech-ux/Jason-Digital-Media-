import type {
  BlogPost,
  BlogTopic,
  CartItem,
  Lead,
  LeadStatus,
  Product,
  ProductCategory,
  SocialPlatform,
  UserPublic,
} from '../types';
import { computeLicensePrice } from './payfast.ts';

export type ProductSortOption = 'featured' | 'price-asc' | 'price-desc';

export interface LeadMetrics {
  totalLeads: number;
  newLeads: number;
  contactedLeads: number;
  qualifiedLeads: number;
  convertedLeads: number;
  whoJustJoinedCount: number;
}

export function computeLeadMetrics(
  leads: Lead[],
  recentMembers: UserPublic[],
): LeadMetrics {
  let newLeads = 0;
  let contactedLeads = 0;
  let qualifiedLeads = 0;
  let convertedLeads = 0;

  for (const lead of leads) {
    if (lead.status === 'New') newLeads += 1;
    else if (lead.status === 'Contacted') contactedLeads += 1;
    else if (lead.status === 'Qualified') qualifiedLeads += 1;
    else if (lead.status === 'Converted') convertedLeads += 1;
  }

  return {
    totalLeads: leads.length,
    newLeads,
    contactedLeads,
    qualifiedLeads,
    convertedLeads,
    whoJustJoinedCount: recentMembers.length,
  };
}

export function filterLeads(
  leads: Lead[],
  searchQuery: string,
  statusFilter: LeadStatus | 'All',
  platformFilter: SocialPlatform | 'All',
): Lead[] {
  const q = searchQuery.trim().toLowerCase();
  return leads.filter((lead) => {
    if (statusFilter !== 'All' && lead.status !== statusFilter) return false;
    if (platformFilter !== 'All' && lead.socialPlatform !== platformFilter) return false;
    if (!q) return true;
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.email.toLowerCase().includes(q) ||
      lead.phone.toLowerCase().includes(q) ||
      lead.socialPlatform.toLowerCase().includes(q) ||
      (lead.notes ?? '').toLowerCase().includes(q)
    );
  });
}

export function filterProducts(
  products: Product[],
  searchQuery: string,
  categoryFilter: ProductCategory | 'All',
): Product[] {
  const q = searchQuery.trim().toLowerCase();
  return products.filter((item) => {
    if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.formatSpec.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}

export function sortProducts(
  products: Product[],
  sortBy: ProductSortOption,
): Product[] {
  if (sortBy === 'featured') {
    return products;
  }
  const copy = [...products];
  if (sortBy === 'price-asc') {
    return copy.sort((a, b) => a.price - b.price);
  }
  return copy.sort((a, b) => b.price - a.price);
}

export function filterPosts(
  posts: BlogPost[],
  searchQuery: string,
  topicFilter: BlogTopic | 'All',
): BlogPost[] {
  const q = searchQuery.trim().toLowerCase();
  return posts.filter((post) => {
    if (topicFilter !== 'All' && post.topic !== topicFilter) return false;
    if (!q) return true;
    return (
      post.title.toLowerCase().includes(q) ||
      post.excerpt.toLowerCase().includes(q) ||
      post.authorName.toLowerCase().includes(q) ||
      post.topic.toLowerCase().includes(q)
    );
  });
}

export function computeCartTotals(items: CartItem[]): {
  itemCount: number;
  subtotal: number;
} {
  let itemCount = 0;
  let subtotal = 0;
  for (const item of items) {
    itemCount += item.quantity;
    subtotal += computeLicensePrice(item.product.price, item.licenseTier) * item.quantity;
  }
  return {
    itemCount,
    subtotal: Math.round(subtotal * 100) / 100,
  };
}

export function formatCurrency(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function formatLeadsCsv(leads: Lead[]): string {
  const header = ['Name', 'Email', 'Phone', 'Social Platform', 'Status', 'Notes'];
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows = leads.map((l) =>
    [
      escape(l.name),
      escape(l.email),
      escape(l.phone),
      escape(l.socialPlatform),
      escape(l.status),
      escape(l.notes ?? ''),
    ].join(','),
  );
  return [header.join(','), ...rows].join('\n');
}
