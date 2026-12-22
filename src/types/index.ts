export type SocialPlatform =
  | 'Instagram'
  | 'YouTube'
  | 'LinkedIn'
  | 'X / Twitter'
  | 'TikTok'
  | 'Facebook'
  | 'Google Search'
  | 'Referral';

export type LeadStatus = 'New' | 'Contacted' | 'Qualified' | 'Converted';

export type ProductCategory = 'Ebooks' | 'Templates' | 'PDFs' | 'Bundles';

export type BlogTopic =
  | 'Digital Publishing'
  | 'Design Systems'
  | 'Creator Growth'
  | 'Workflows';

export type AppTab = 'store' | 'blog' | 'analytics' | 'dashboard' | 'account';

export type LicenseTier = 'personal' | 'commercial';

export interface Product {
  id: string;
  title: string;
  category: ProductCategory;
  price: number;
  originalPrice?: number;
  formatSpec: string;
  pagesOrItems: string;
  fileSize?: string;
  updatedLabel?: string;
  summary: string;
  description: string;
  imageUrl: string;
  highlights: string[];
  tableOfContents?: string[];
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlogPost {
  id: string;
  title: string;
  topic: BlogTopic;
  authorName: string;
  readTime: string;
  excerpt: string;
  content: string;
  imageUrl: string;
  publishedDate: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string;
  socialPlatform: SocialPlatform;
  status: LeadStatus;
  notes?: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtIso?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  company?: string;
  roleTitle?: string;
  bio?: string;
  photoURL?: string;
  newsletterOptIn?: boolean;
  chatAlerts?: boolean;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPublic {
  uid: string;
  displayName: string;
  roleTitle?: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
  joinedAtIso?: string;
}

export interface ChatThread {
  id: string;
  userId: string;
  userName: string;
  status: 'Open' | 'Resolved';
  lastMessage: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'admin';
  text: string;
  createdAt?: unknown;
  createdAtIso?: string;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  totalAmount: number;
  itemTitles: string[];
  status: 'Completed' | 'Refunded';
  createdAt?: unknown;
  createdAtIso?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  licenseTier: LicenseTier;
}

export interface PayFastCheckoutResponse {
  configured: boolean;
  mode: 'sandbox' | 'live' | 'sandbox-preview';
  actionUrl: string | null;
  orderId: string;
  fields: Record<string, string>;
  summary: {
    subtotalUsd: number;
    discountUsd: number;
    totalUsd: number;
    totalZar: number;
    appliedPromo: string | null;
    itemSummary: string;
  };
  message?: string;
}
