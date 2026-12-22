import { BarChart3, CheckCircle2, Download, FileText, Printer, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  BlogPost,
  Lead,
  Order,
  Product,
  SocialPlatform,
  UserPublic,
} from '../types';
import {
  type ReportTimeframe,
  computeAnalyticsReport,
  filterOrders,
  formatExecutiveReportCsv,
  formatExecutiveReportMarkdown,
} from '../utils/analyticsLogic';
import { formatCurrency } from '../utils/crmLogic';
import { USD_TO_ZAR_RATE, formatZar } from '../utils/payfast';

interface AnalyticsReportingPanelProps {
  leads: Lead[];
  orders: Order[];
  products: Product[];
  posts: BlogPost[];
  members: UserPublic[];
  onFilterByPlatform: (platform: SocialPlatform) => void;
}

const TIMEFRAMES: { id: ReportTimeframe; label: string }[] = [
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'all', label: 'All Time' },
];

export function AnalyticsReportingPanel({
  leads,
  orders,
  products,
  posts,
  members,
  onFilterByPlatform,
}: AnalyticsReportingPanelProps) {
  const [timeframe, setTimeframe] = useState<ReportTimeframe>('30d');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'All' | 'Completed' | 'Refunded'>(
    'All',
  );

  const report = useMemo(
    () =>
      computeAnalyticsReport({
        leads,
        orders,
        products,
        posts,
        members,
        timeframe,
      }),
    [leads, orders, products, posts, members, timeframe],
  );

  const visibleOrders = useMemo(
    () => filterOrders(orders, orderSearch, orderStatusFilter),
    [orders, orderSearch, orderStatusFilter],
  );

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxPlatformCount = Math.max(
    1,
    ...report.platformBreakdown.map((item) => item.count),
  );
  const maxDailyCount = Math.max(
    1,
    ...report.dailyActivity.map((pt) => Math.max(pt.leadsCount, pt.membersCount)),
  );

  return (
    <div className="space-y-6">
      {/* Reporting Controls Bar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-stone-700">Reporting Window</span>
          <div
            role="tablist"
            aria-label="Analytics reporting timeframe"
            className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-lg"
          >
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf.id;
              return (
                <button
                  key={tf.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTimeframe(tf.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                formatExecutiveReportCsv(report),
                `jason-digital-media-report-${timeframe}.csv`,
                'text/csv;charset=utf-8;',
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-100 btn-interactive whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download Report CSV
          </button>

          <button
            type="button"
            onClick={() =>
              downloadFile(
                formatExecutiveReportMarkdown(report),
                `jason-digital-media-executive-summary-${timeframe}.md`,
                'text/markdown;charset=utf-8;',
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-stone-300 text-stone-800 rounded-lg hover:bg-stone-100 btn-interactive whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Export Summary (.md)
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-800 btn-interactive whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Executive Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1 card-interactive">
          <p className="text-xs font-medium text-stone-500">Pipeline Conversion Rate</p>
          <p
            data-testid="analytics-conversion-rate"
            className="font-mono text-3xl font-semibold text-stone-900 tabular-nums"
          >
            {report.conversionRate}%
          </p>
          <p className="text-xs text-stone-600 tabular-nums">
            {report.convertedLeads} of {report.totalLeads} leads converted
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1 card-interactive">
          <p className="text-xs font-medium text-stone-500">Digital Store Revenue</p>
          <p
            data-testid="analytics-total-revenue"
            className="font-mono text-3xl font-semibold text-stone-900 tabular-nums"
          >
            {formatCurrency(report.totalRevenue)}
          </p>
          <p className="text-xs text-emerald-700 font-medium font-mono tabular-nums">
            {formatZar(report.totalRevenueZar)} · {report.orderCount} orders (Avg{' '}
            {formatCurrency(report.averageOrderValue)})
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1 card-interactive">
          <p className="text-xs font-medium text-stone-500">Top Acquisition Channel</p>
          <p className="font-display text-2xl font-semibold text-stone-900 truncate pt-0.5">
            {report.topPlatform ? report.topPlatform.platform : 'No Leads Yet'}
          </p>
          <p className="text-xs text-stone-600 tabular-nums">
            {report.topPlatform
              ? `${report.topPlatform.count} leads (${report.topPlatform.sharePercent}% share)`
              : 'Add leads to measure channel share'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-1 card-interactive">
          <p className="text-xs font-medium text-stone-500">Catalog & Editorial Assets</p>
          <p className="font-mono text-3xl font-semibold text-stone-900 tabular-nums">
            {report.productCount + report.postCount}
          </p>
          <p className="text-xs text-stone-600 tabular-nums">
            {report.productCount} products · {report.postCount} blog essays
          </p>
        </div>
      </div>

      {/* Charts Row 1: Platform Attribution + Pipeline Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Social Platform Attribution Chart */}
        <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-stone-900">
                Lead Acquisition by Social Platform
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Click any platform row to drill into filtered Database Development records.
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-stone-400 shrink-0 mt-1" />
          </div>

          {report.platformBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-500">
              No lead records in the selected timeframe.
            </div>
          ) : (
            <div className="space-y-3.5">
              {report.platformBreakdown.map((row) => {
                const barWidth = Math.max(6, Math.round((row.count / maxPlatformCount) * 100));
                return (
                  <button
                    key={row.platform}
                    type="button"
                    onClick={() => onFilterByPlatform(row.platform)}
                    className="w-full text-left group space-y-1.5 py-1 rounded-lg hover:bg-stone-50 px-2 -mx-2 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-900 group-hover:underline underline-offset-4">
                        {row.platform}
                      </span>
                      <span className="font-mono text-stone-600 tabular-nums">
                        {row.count} leads ({row.sharePercent}%) · {row.conversionRate}% conv.
                      </span>
                    </div>
                    <div className="w-full h-3 bg-stone-100 rounded-sm overflow-hidden">
                      <svg
                        width="100%"
                        height="12"
                        aria-hidden="true"
                        className="block"
                      >
                        <rect
                          x="0"
                          y="0"
                          width={`${barWidth}%`}
                          height="12"
                          rx="2"
                          className="fill-stone-900 group-hover:fill-stone-700 transition-colors"
                        />
                      </svg>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Pipeline Stage Funnel */}
        <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-stone-100 pb-4">
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Pipeline Stage Distribution
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Stage-by-stage breakdown of active prospect progression.
            </p>
          </div>

          <div className="space-y-4">
            {report.funnelStages.map((stage) => {
              const widthPct = Math.max(
                stage.count > 0 ? 8 : 0,
                Math.round(stage.percentOfTotal),
              );
              const fillClass =
                stage.stage === 'New'
                  ? 'fill-amber-600'
                  : stage.stage === 'Contacted'
                    ? 'fill-sky-700'
                    : stage.stage === 'Qualified'
                      ? 'fill-stone-700'
                      : 'fill-emerald-700';

              return (
                <div key={stage.stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-900">{stage.stage}</span>
                    <span className="font-mono text-stone-600 tabular-nums">
                      {stage.count} ({stage.percentOfTotal}%)
                    </span>
                  </div>
                  <div className="w-full h-3 bg-stone-100 rounded-sm overflow-hidden">
                    <svg width="100%" height="12" aria-hidden="true" className="block">
                      <rect
                        x="0"
                        y="0"
                        width={`${widthPct}%`}
                        height="12"
                        rx="2"
                        className={fillClass}
                      />
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Charts Row 2: 7-Day Activity Chart + Catalog & Order Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 7-Day Acquisition & Member Activity SVG Chart */}
        <section className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-stone-900">
                7-Day Lead & Signup Velocity
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Daily comparison of inbound leads versus newly joined accounts.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-stone-900 rounded-xs inline-block" />
                Leads
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-emerald-700 rounded-xs inline-block" />
                Joined
              </span>
            </div>
          </div>

          <div className="w-full pt-2">
            <svg
              viewBox="0 0 560 190"
              role="img"
              aria-label="7-day lead and member signup chart"
              className="w-full h-48 overflow-visible"
            >
              <line x1="20" y1="150" x2="545" y2="150" stroke="#E7E5E4" strokeWidth="1" />
              <line
                x1="20"
                y1="85"
                x2="545"
                y2="85"
                stroke="#F5F5F4"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <line
                x1="20"
                y1="20"
                x2="545"
                y2="20"
                stroke="#F5F5F4"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {report.dailyActivity.map((pt, index) => {
                const groupX = 35 + index * 74;
                const leadsH = Math.round((pt.leadsCount / maxDailyCount) * 120);
                const membersH = Math.round((pt.membersCount / maxDailyCount) * 120);

                return (
                  <g key={pt.dateKey}>
                    <rect
                      x={groupX}
                      y={150 - leadsH}
                      width="18"
                      height={Math.max(2, leadsH)}
                      rx="2"
                      fill="#1C1917"
                    />
                    {pt.leadsCount > 0 && (
                      <text
                        x={groupX + 9}
                        y={144 - leadsH}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#1C1917"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pt.leadsCount}
                      </text>
                    )}

                    <rect
                      x={groupX + 22}
                      y={150 - membersH}
                      width="18"
                      height={Math.max(2, membersH)}
                      rx="2"
                      fill="#15803D"
                    />
                    {pt.membersCount > 0 && (
                      <text
                        x={groupX + 31}
                        y={144 - membersH}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#15803D"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pt.membersCount}
                      </text>
                    )}

                    <text
                      x={groupX + 20}
                      y="170"
                      textAnchor="middle"
                      fontSize="10"
                      fill="#78716C"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Catalog Mix & Revenue Ledger */}
        <section className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-stone-100 pb-4">
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Digital Catalog Mix & Valuation
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Active SKU distribution and pricing across ebooks, templates, PDFs, and bundles.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-xs font-semibold text-stone-600">
                  <th className="py-2.5 pr-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Editions</th>
                  <th className="py-2.5 px-3 text-right">Avg Price</th>
                  <th className="py-2.5 pl-3 text-right">Catalog Sum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {report.categoryBreakdown.map((cat) => (
                  <tr key={cat.category} className="hover:bg-stone-50 transition-colors">
                    <td className="py-3 pr-3 font-medium text-stone-900">{cat.category}</td>
                    <td className="py-3 px-3 text-right font-mono text-stone-700 tabular-nums">
                      {cat.productCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-stone-700 tabular-nums">
                      {formatCurrency(cat.averagePrice)}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium text-stone-900 tabular-nums">
                      {formatCurrency(cat.catalogValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Orders & PayFast Transactions Ledger */}
      <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-100 pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Orders & PayFast Revenue Ledger
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Completed digital editions and PayFast ZAR settlements across your store.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search customer, order ID, or edition"
                aria-label="Search orders"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <select
              value={orderStatusFilter}
              onChange={(e) =>
                setOrderStatusFilter(e.target.value as 'All' | 'Completed' | 'Refunded')
              }
              aria-label="Filter orders by status"
              className="px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-lg text-stone-800"
            >
              <option value="All">All Order Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                <th className="py-2.5 px-3">Order Reference</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Editions Purchased</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount (USD)</th>
                <th className="py-2.5 px-3 text-right">PayFast (ZAR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {visibleOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-stone-500">
                    No matching digital orders found for your current filter.
                  </td>
                </tr>
              ) : (
                visibleOrders.map((order) => {
                  const zarValue = Math.round(order.totalAmount * USD_TO_ZAR_RATE * 100) / 100;
                  return (
                    <tr key={order.id} className="hover:bg-stone-50 transition-colors">
                      <td className="py-3 px-3 font-mono text-xs text-stone-600 tabular-nums whitespace-nowrap">
                        {order.id}
                      </td>
                      <td className="py-3 px-3 font-medium text-stone-900">
                        {order.customerName}
                      </td>
                      <td className="py-3 px-3 text-xs text-stone-600">
                        {order.itemTitles.join(', ')}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            order.status === 'Completed' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {order.status === 'Completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          {order.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-stone-900 tabular-nums">
                        {formatCurrency(order.totalAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-stone-600 tabular-nums whitespace-nowrap">
                        {formatZar(zarValue)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
