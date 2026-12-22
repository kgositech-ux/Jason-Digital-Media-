import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCartTotals,
  computeLeadMetrics,
  filterLeads,
  filterPosts,
  filterProducts,
  formatCurrency,
  formatLeadsCsv,
  sortProducts,
} from './crmLogic.ts';
import { validateLeadInput } from './validation.ts';
import type { BlogPost, Lead, Product, UserPublic } from '../types/index.ts';

const sampleLeads: Lead[] = [
  {
    id: 'l1',
    name: 'Clara Vance',
    phone: '+1 415 555 0101',
    email: 'clara@vance.co',
    socialPlatform: 'Instagram',
    status: 'New',
    ownerId: 'u1',
  },
  {
    id: 'l2',
    name: 'Marcus Sterling',
    phone: '+1 212 555 0188',
    email: 'marcus@sterling.io',
    socialPlatform: 'LinkedIn',
    status: 'Contacted',
    ownerId: 'u1',
  },
  {
    id: 'l3',
    name: 'Elena Rostova',
    phone: '+44 20 7946 0011',
    email: 'elena@rostova.studio',
    socialPlatform: 'YouTube',
    status: 'Converted',
    ownerId: 'u1',
  },
];

const sampleMembers: UserPublic[] = [
  { uid: 'm1', displayName: 'Howard Magan', roleTitle: 'Lead Admin' },
  { uid: 'm2', displayName: 'Clara Vance', roleTitle: 'Design Director' },
];

test('computeLeadMetrics returns accurate KPI counts', () => {
  const metrics = computeLeadMetrics(sampleLeads, sampleMembers);
  assert.equal(metrics.totalLeads, 3);
  assert.equal(metrics.newLeads, 1);
  assert.equal(metrics.contactedLeads, 1);
  assert.equal(metrics.convertedLeads, 1);
  assert.equal(metrics.whoJustJoinedCount, 2);
});

test('filterLeads matches query, status, and social platform', () => {
  assert.equal(filterLeads(sampleLeads, 'clara', 'All', 'All').length, 1);
  assert.equal(filterLeads(sampleLeads, '', 'Contacted', 'All').length, 1);
  assert.equal(filterLeads(sampleLeads, '', 'All', 'YouTube').length, 1);
  assert.equal(filterLeads(sampleLeads, 'missing', 'All', 'All').length, 0);
});

test('filterProducts, sortProducts, and filterPosts filter and sort accurately', () => {
  const products: Product[] = [
    {
      id: 'p1',
      title: 'Editorial Ebook System',
      category: 'Ebooks',
      price: 49,
      formatSpec: 'PDF + ePub',
      pagesOrItems: '180 Pages',
      summary: 'Publishing guide',
      description: 'Full guide',
      imageUrl: '/img.jpg',
      highlights: ['A'],
      ownerId: 'u1',
    },
    {
      id: 'p2',
      title: 'Notion Creator OS',
      category: 'Templates',
      price: 79,
      formatSpec: 'Notion',
      pagesOrItems: '14 Modules',
      summary: 'Operations hub',
      description: 'Workspace',
      imageUrl: '/img2.jpg',
      highlights: ['B'],
      ownerId: 'u1',
    },
  ];
  assert.equal(filterProducts(products, 'notion', 'All').length, 1);
  assert.equal(filterProducts(products, '', 'Ebooks').length, 1);
  assert.equal(sortProducts(products, 'price-desc')[0].id, 'p2');
  assert.equal(sortProducts(products, 'price-asc')[0].id, 'p1');

  const posts: BlogPost[] = [
    {
      id: 'b1',
      title: 'Grid Typography',
      topic: 'Design Systems',
      authorName: 'Jason Reed',
      readTime: '6 min read',
      excerpt: 'Swiss grids for web.',
      content: 'Long body',
      imageUrl: '/b1.jpg',
      publishedDate: 'Dec 2026',
      ownerId: 'u1',
    },
  ];
  assert.equal(filterPosts(posts, 'swiss', 'Design Systems').length, 1);
  assert.equal(filterPosts(posts, 'swiss', 'Workflows').length, 0);
});

test('computeCartTotals and formatCurrency compute clean totals across license tiers', () => {
  const product: Product = {
    id: 'p1',
    title: 'PDF Playbook',
    category: 'PDFs',
    price: 40,
    formatSpec: 'PDF',
    pagesOrItems: '90 Pages',
    summary: 'Playbook',
    description: 'Details',
    imageUrl: '/p.jpg',
    highlights: ['X'],
    ownerId: 'u1',
  };
  const personalTotals = computeCartTotals([{ product, quantity: 2, licenseTier: 'personal' }]);
  assert.equal(personalTotals.itemCount, 2);
  assert.equal(personalTotals.subtotal, 80);
  assert.equal(formatCurrency(personalTotals.subtotal), '$80.00');

  const mixedTotals = computeCartTotals([
    { product, quantity: 1, licenseTier: 'personal' },
    { product, quantity: 1, licenseTier: 'commercial' },
  ]);
  assert.equal(mixedTotals.itemCount, 2);
  assert.equal(mixedTotals.subtotal, 128);
});

test('validateLeadInput validates required fields and email format', () => {
  const invalid = validateLeadInput({
    name: '',
    phone: '1',
    email: 'not-an-email',
    socialPlatform: 'Instagram',
    status: 'New',
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.length, 3);

  const valid = validateLeadInput({
    name: 'Nora Patel',
    phone: '+1 310 555 0144',
    email: 'nora@patel.design',
    socialPlatform: 'LinkedIn',
    status: 'New',
  });
  assert.equal(valid.valid, true);
});

test('formatLeadsCsv escapes quotes and includes headers', () => {
  const csv = formatLeadsCsv([
    {
      id: '1',
      name: 'Ada "Lovelace"',
      phone: '555-1234',
      email: 'ada@analytical.org',
      socialPlatform: 'Referral',
      status: 'Qualified',
      ownerId: 'u1',
    },
  ]);
  assert.match(csv, /^Name,Email,Phone,Social Platform,Status,Notes/);
  assert.match(csv, /"Ada ""Lovelace"""/);
});
