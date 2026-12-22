import type {
  BlogPost,
  Lead,
  LeadStatus,
  Order,
  Product,
  ProductCategory,
  SocialPlatform,
  UserPublic,
} from '../types/index.ts';
import { USD_TO_ZAR_RATE } from './payfast.ts';
import { LEAD_STATUSES, SOCIAL_PLATFORMS } from './validation.ts';

export type ReportTimeframe = '7d' | '30d' | 'all';

export interface PlatformMetric {
  platform: SocialPlatform;
  count: number;
  contactedOrLaterCount: number;
  convertedCount: number;
  conversionRate: number;
  sharePercent: number;
}

export interface FunnelStageMetric {
  stage: LeadStatus;
  count: number;
  percentOfTotal: number;
}

export interface DailyActivityPoint {
  dateKey: string;
  label: string;
  leadsCount: number;
  membersCount: number;
}

export interface CategoryMixMetric {
  category: ProductCategory;
  productCount: number;
  averagePrice: number;
  catalogValue: number;
}

export interface AnalyticsReport {
  timeframe: ReportTimeframe;
  generatedAtIso: string;
  totalLeads: number;
  newLeads: number;
  contactedLeads: number;
  qualifiedLeads: number;
  convertedLeads: number;
  conversionRate: number;
  totalRevenue: number;
  totalRevenueZar: number;
  orderCount: number;
  averageOrderValue: number;
  memberCount: number;
  productCount: number;
  postCount: number;
  topPlatform: {
    platform: SocialPlatform;
    count: number;
    sharePercent: number;
  } | null;
  platformBreakdown: PlatformMetric[];
  funnelStages: FunnelStageMetric[];
  dailyActivity: DailyActivityPoint[];
  categoryBreakdown: CategoryMixMetric[];
}

function parseItemDate(iso?: string, rawTimestamp?: unknown): Date | null {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const maybeTs = rawTimestamp as { toDate?: () => Date } | undefined;
  if (maybeTs && typeof maybeTs.toDate === 'function') {
    const d = maybeTs.toDate();
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

function isWithinTimeframe(
  date: Date | null,
  timeframe: ReportTimeframe,
  now: Date,
): boolean {
  if (timeframe === 'all' || !date) return true;
  const days = timeframe === '7d' ? 7 : 30;
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
  return date.getTime() >= cutoff;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function filterOrders(
  orders: Order[],
  searchQuery: string,
  statusFilter: 'All' | 'Completed' | 'Refunded',
): Order[] {
  const q = searchQuery.trim().toLowerCase();
  return orders.filter((order) => {
    if (statusFilter !== 'All' && order.status !== statusFilter) return false;
    if (!q) return true;
    return (
      order.id.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      order.itemTitles.some((title) => title.toLowerCase().includes(q))
    );
  });
}

export function computeAnalyticsReport(params: {
  leads: Lead[];
  orders: Order[];
  products: Product[];
  posts: BlogPost[];
  members: UserPublic[];
  timeframe: ReportTimeframe;
  referenceDate?: Date;
}): AnalyticsReport {
  const now = params.referenceDate ?? new Date();

  const scopedLeads = params.leads.filter((lead) =>
    isWithinTimeframe(parseItemDate(lead.createdAtIso, lead.createdAt), params.timeframe, now),
  );
  const scopedOrders = params.orders.filter(
    (order) =>
      order.status === 'Completed' &&
      isWithinTimeframe(parseItemDate(order.createdAtIso, order.createdAt), params.timeframe, now),
  );
  const scopedMembers = params.members.filter((member) =>
    isWithinTimeframe(parseItemDate(member.joinedAtIso, member.joinedAt), params.timeframe, now),
  );

  // Funnel counts
  const statusCounts: Record<LeadStatus, number> = {
    New: 0,
    Contacted: 0,
    Qualified: 0,
    Converted: 0,
  };
  for (const lead of scopedLeads) {
    if (lead.status in statusCounts) {
      statusCounts[lead.status] += 1;
    }
  }

  const totalLeads = scopedLeads.length;
  const convertedLeads = statusCounts.Converted;
  const conversionRate =
    totalLeads > 0 ? roundOneDecimal((convertedLeads / totalLeads) * 100) : 0;

  const funnelStages: FunnelStageMetric[] = LEAD_STATUSES.map((stage) => ({
    stage,
    count: statusCounts[stage],
    percentOfTotal:
      totalLeads > 0 ? roundOneDecimal((statusCounts[stage] / totalLeads) * 100) : 0,
  }));

  // Platform attribution
  const platformMap = new Map<
    SocialPlatform,
    { count: number; contactedOrLaterCount: number; convertedCount: number }
  >();
  for (const p of SOCIAL_PLATFORMS) {
    platformMap.set(p, { count: 0, contactedOrLaterCount: 0, convertedCount: 0 });
  }
  for (const lead of scopedLeads) {
    const entry = platformMap.get(lead.socialPlatform);
    if (!entry) continue;
    entry.count += 1;
    if (lead.status !== 'New') entry.contactedOrLaterCount += 1;
    if (lead.status === 'Converted') entry.convertedCount += 1;
  }

  const platformBreakdown: PlatformMetric[] = Array.from(platformMap.entries())
    .map(([platform, data]) => ({
      platform,
      count: data.count,
      contactedOrLaterCount: data.contactedOrLaterCount,
      convertedCount: data.convertedCount,
      conversionRate:
        data.count > 0 ? roundOneDecimal((data.convertedCount / data.count) * 100) : 0,
      sharePercent: totalLeads > 0 ? roundOneDecimal((data.count / totalLeads) * 100) : 0,
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.platform.localeCompare(b.platform));

  const topPlatform =
    platformBreakdown.length > 0
      ? {
          platform: platformBreakdown[0].platform,
          count: platformBreakdown[0].count,
          sharePercent: platformBreakdown[0].sharePercent,
        }
      : null;

  // Revenue metrics
  let totalRevenue = 0;
  for (const order of scopedOrders) {
    totalRevenue += Number(order.totalAmount || 0);
  }
  totalRevenue = Math.round(totalRevenue * 100) / 100;
  const totalRevenueZar = Math.round(totalRevenue * USD_TO_ZAR_RATE * 100) / 100;
  const orderCount = scopedOrders.length;
  const averageOrderValue =
    orderCount > 0 ? Math.round((totalRevenue / orderCount) * 100) / 100 : 0;

  // 7-day timeline buckets ending on referenceDate
  const dailyActivity: DailyActivityPoint[] = [];
  const dayBuckets = new Map<string, DailyActivityPoint>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
    const dateKey = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const point: DailyActivityPoint = {
      dateKey,
      label,
      leadsCount: 0,
      membersCount: 0,
    };
    dailyActivity.push(point);
    dayBuckets.set(dateKey, point);
  }

  for (const lead of scopedLeads) {
    const dt = parseItemDate(lead.createdAtIso, lead.createdAt);
    if (!dt) continue;
    const bucket = dayBuckets.get(dt.toISOString().slice(0, 10));
    if (bucket) bucket.leadsCount += 1;
  }

  for (const member of scopedMembers) {
    const dt = parseItemDate(member.joinedAtIso, member.joinedAt);
    if (!dt) continue;
    const bucket = dayBuckets.get(dt.toISOString().slice(0, 10));
    if (bucket) bucket.membersCount += 1;
  }

  // Catalog mix
  const categories: ProductCategory[] = ['Ebooks', 'Templates', 'PDFs', 'Bundles'];
  const categoryBreakdown: CategoryMixMetric[] = categories.map((category) => {
    const items = params.products.filter((p) => p.category === category);
    const sum = items.reduce((acc, p) => acc + Number(p.price || 0), 0);
    return {
      category,
      productCount: items.length,
      averagePrice:
        items.length > 0 ? Math.round((sum / items.length) * 100) / 100 : 0,
      catalogValue: Math.round(sum * 100) / 100,
    };
  });

  return {
    timeframe: params.timeframe,
    generatedAtIso: now.toISOString(),
    totalLeads,
    newLeads: statusCounts.New,
    contactedLeads: statusCounts.Contacted,
    qualifiedLeads: statusCounts.Qualified,
    convertedLeads,
    conversionRate,
    totalRevenue,
    totalRevenueZar,
    orderCount,
    averageOrderValue,
    memberCount: scopedMembers.length,
    productCount: params.products.length,
    postCount: params.posts.length,
    topPlatform,
    platformBreakdown,
    funnelStages,
    dailyActivity,
    categoryBreakdown,
  };
}

export function formatExecutiveReportCsv(report: AnalyticsReport): string {
  const lines: string[] = [
    'Section,Metric,Value,Detail',
    `Summary,Timeframe,${report.timeframe},${report.generatedAtIso.slice(0, 10)}`,
    `Summary,Total Leads,${report.totalLeads},100%`,
    `Summary,Conversion Rate,${report.conversionRate}%,${report.convertedLeads} converted`,
    `Summary,Digital Store Revenue (USD),$${report.totalRevenue.toFixed(2)},${report.orderCount} completed orders`,
    `Summary,Digital Store Revenue (ZAR),R ${report.totalRevenueZar.toFixed(2)},PayFast settlement equivalent`,
    `Summary,Average Order Value,$${report.averageOrderValue.toFixed(2)},`,
    `Summary,Who Just Joined,${report.memberCount},New accounts`,
  ];

  for (const row of report.platformBreakdown) {
    lines.push(
      `Platform,${row.platform},${row.count},${row.sharePercent}% share | ${row.conversionRate}% converted`,
    );
  }

  for (const stage of report.funnelStages) {
    lines.push(`Funnel,${stage.stage},${stage.count},${stage.percentOfTotal}% of leads`);
  }

  for (const cat of report.categoryBreakdown) {
    lines.push(
      `Catalog,${cat.category},${cat.productCount} SKUs,Avg $${cat.averagePrice.toFixed(2)}`,
    );
  }

  return lines.join('\n');
}

export function formatExecutiveReportMarkdown(report: AnalyticsReport): string {
  const topChannel = report.topPlatform
    ? `${report.topPlatform.platform} (${report.topPlatform.count} leads, ${report.topPlatform.sharePercent}%)`
    : 'N/A';

  const platformRows =
    report.platformBreakdown.length > 0
      ? report.platformBreakdown
          .map(
            (p) =>
              `| ${p.platform} | ${p.count} | ${p.sharePercent}% | ${p.convertedCount} (${p.conversionRate}%) |`,
          )
          .join('\n')
      : '| None | 0 | 0% | 0 (0%) |';

  const catalogRows = report.categoryBreakdown
    .map(
      (c) =>
        `| ${c.category} | ${c.productCount} | $${c.averagePrice.toFixed(2)} | $${c.catalogValue.toFixed(2)} |`,
    )
    .join('\n');

  return `# Jason Digital Media — Analytics & Pipeline Report

- **Timeframe**: ${report.timeframe === 'all' ? 'All Time' : `Last ${report.timeframe === '7d' ? '7' : '30'} Days`}
- **Generated**: ${report.generatedAtIso.slice(0, 10)}
- **Total Leads**: ${report.totalLeads} (New: ${report.newLeads}, Contacted: ${report.contactedLeads}, Qualified: ${report.qualifiedLeads}, Converted: ${report.convertedLeads})
- **Pipeline Conversion Rate**: ${report.conversionRate}%
- **Top Acquisition Channel**: ${topChannel}
- **Digital Store Revenue**: $${report.totalRevenue.toFixed(2)} USD (R ${report.totalRevenueZar.toFixed(2)} ZAR) across ${report.orderCount} orders (AOV: $${report.averageOrderValue.toFixed(2)})
- **Member Accounts Joined**: ${report.memberCount}
- **Published Assets**: ${report.productCount} products, ${report.postCount} journal essays

## Social Platform Attribution

| Platform | Leads | Share | Converted |
| --- | --- | --- | --- |
${platformRows}

## Digital Catalog Breakdown

| Category | Editions | Avg Price | Catalog Value |
| --- | --- | --- | --- |
${catalogRows}
`;
}
