import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAnalyticsReport,
  filterOrders,
  formatExecutiveReportCsv,
  formatExecutiveReportMarkdown,
} from './analyticsLogic.ts';
import type { BlogPost, Lead, Order, Product, UserPublic } from '../types/index.ts';

const refDate = new Date('2026-12-22T12:00:00.000Z');

const leads: Lead[] = [
  {
    id: '1',
    name: 'A',
    phone: '111',
    email: 'a@example.com',
    socialPlatform: 'Instagram',
    status: 'New',
    ownerId: 'u1',
    createdAtIso: '2026-12-21T10:00:00.000Z',
  },
  {
    id: '2',
    name: 'B',
    phone: '222',
    email: 'b@example.com',
    socialPlatform: 'Instagram',
    status: 'Converted',
    ownerId: 'u1',
    createdAtIso: '2026-12-20T10:00:00.000Z',
  },
  {
    id: '3',
    name: 'C',
    phone: '333',
    email: 'c@example.com',
    socialPlatform: 'LinkedIn',
    status: 'Contacted',
    ownerId: 'u1',
    createdAtIso: '2026-12-01T10:00:00.000Z', // outside 7d, inside 30d
  },
];

const orders: Order[] = [
  {
    id: 'o1',
    userId: 'u1',
    customerName: 'B',
    totalAmount: 165,
    itemTitles: ['Bundle'],
    status: 'Completed',
    createdAtIso: '2026-12-21T11:00:00.000Z',
  },
  {
    id: 'o2',
    userId: 'u2',
    customerName: 'Refunded User',
    totalAmount: 50,
    itemTitles: ['Ebook'],
    status: 'Refunded',
    createdAtIso: '2026-12-21T11:00:00.000Z',
  },
];

const products: Product[] = [
  {
    id: 'p1',
    title: 'Ebook 1',
    category: 'Ebooks',
    price: 40,
    formatSpec: 'PDF',
    pagesOrItems: '100 Pages',
    summary: 'S',
    description: 'D',
    imageUrl: '/a.jpg',
    highlights: ['H'],
    ownerId: 'u1',
  },
  {
    id: 'p2',
    title: 'Template 1',
    category: 'Templates',
    price: 80,
    formatSpec: 'Notion',
    pagesOrItems: '10 Modules',
    summary: 'S',
    description: 'D',
    imageUrl: '/b.jpg',
    highlights: ['H'],
    ownerId: 'u1',
  },
];

const posts: BlogPost[] = [
  {
    id: 'post1',
    title: 'Essay 1',
    topic: 'Digital Publishing',
    authorName: 'Jason',
    readTime: '5 min',
    excerpt: 'E',
    content: 'C',
    imageUrl: '/c.jpg',
    publishedDate: 'Dec 2026',
    ownerId: 'u1',
  },
];

const members: UserPublic[] = [
  { uid: 'm1', displayName: 'M1', joinedAtIso: '2026-12-21T09:00:00.000Z' },
  { uid: 'm2', displayName: 'M2', joinedAtIso: '2026-11-10T09:00:00.000Z' },
];

test('computeAnalyticsReport scopes by timeframe and calculates conversion & revenue', () => {
  const report7d = computeAnalyticsReport({
    leads,
    orders,
    products,
    posts,
    members,
    timeframe: '7d',
    referenceDate: refDate,
  });

  assert.equal(report7d.totalLeads, 2);
  assert.equal(report7d.convertedLeads, 1);
  assert.equal(report7d.conversionRate, 50);
  assert.equal(report7d.totalRevenue, 165); // excludes Refunded
  assert.equal(report7d.totalRevenueZar, 2970);
  assert.equal(report7d.orderCount, 1);
  assert.equal(report7d.averageOrderValue, 165);
  assert.equal(report7d.memberCount, 1);
  assert.equal(report7d.topPlatform?.platform, 'Instagram');
  assert.equal(report7d.dailyActivity.length, 7);

  const dec21 = report7d.dailyActivity.find((d) => d.dateKey === '2026-12-21');
  assert.equal(dec21?.leadsCount, 1);
  assert.equal(dec21?.membersCount, 1);
});

test('computeAnalyticsReport all-time includes all leads and computes catalog mix', () => {
  const reportAll = computeAnalyticsReport({
    leads,
    orders,
    products,
    posts,
    members,
    timeframe: 'all',
    referenceDate: refDate,
  });

  assert.equal(reportAll.totalLeads, 3);
  assert.equal(reportAll.platformBreakdown.length, 2);
  assert.equal(reportAll.memberCount, 2);
  const ebooks = reportAll.categoryBreakdown.find((c) => c.category === 'Ebooks');
  assert.equal(ebooks?.productCount, 1);
  assert.equal(ebooks?.averagePrice, 40);
});

test('filterOrders matches query and status filter cleanly', () => {
  assert.equal(filterOrders(orders, '', 'All').length, 2);
  assert.equal(filterOrders(orders, '', 'Completed').length, 1);
  assert.equal(filterOrders(orders, 'bundle', 'Completed').length, 1);
  assert.equal(filterOrders(orders, 'bundle', 'Refunded').length, 0);
});

test('formatExecutiveReportCsv and Markdown include core reporting sections', () => {
  const report = computeAnalyticsReport({
    leads,
    orders,
    products,
    posts,
    members,
    timeframe: '30d',
    referenceDate: refDate,
  });

  const csv = formatExecutiveReportCsv(report);
  assert.match(csv, /Summary,Conversion Rate,33.3%/);
  assert.match(csv, /Platform,Instagram,2/);

  const md = formatExecutiveReportMarkdown(report);
  assert.match(md, /# Jason Digital Media — Analytics & Pipeline Report/);
  assert.match(md, /\| Instagram \| 2 \|/);
});
