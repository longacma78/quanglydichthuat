import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  GitBranch,
  Globe2,
  Inbox,
  Languages,
  MessageSquare,
  Plus,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  daysUntil,
  formatDateTime,
  formatVnd,
  PRIORITY_LABELS,
  PRIORITY_TEXT_COLORS,
  REQUEST_STATUS_COLORS,
  REQUEST_STATUS_LABELS,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
  VERSION_STATUS_COLORS,
  VERSION_STATUS_LABELS,
  type DashboardData,
} from '../types/domain.ts';
import type { NavRoute } from '../components/AppShell.tsx';

interface DashboardViewProps {
  refreshKey: number;
  userName: string;
  userRole: string;
  onOpenDossier: (id: string) => void;
  onNavigate: (route: NavRoute) => void;
  onCreateDossier: () => void;
  onOpenUrgentDossiers: () => void;
  notify?: (message: string, tone?: 'success' | 'error') => void;
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#94a3b8',
  pending: '#64748b',
  in_progress: '#2B5B84',
  review: '#d97706',
  approved: '#15803d',
  archived: '#cbd5e1',
};

const REQUEST_BAR_COLORS: Record<string, string> = {
  new: '#d97706',
  reviewing: '#2B5B84',
  quoted: '#475569',
  converted: '#15803d',
  rejected: '#b91c1c',
};

type QueueTab = 'requests' | 'flagged' | 'deadlines' | 'versions';
type DistTab = 'status' | 'requests' | 'domain';

export function DashboardView({
  refreshKey,
  userName,
  userRole,
  onOpenDossier,
  onNavigate,
  onCreateDossier,
  onOpenUrgentDossiers,
  notify,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const [activityMetric, setActivityMetric] = useState<'words' | 'versions'>('words');
  const [distTab, setDistTab] = useState<DistTab>('status');
  const [queueTab, setQueueTab] = useState<QueueTab>('requests');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Không thể tải thống kê tổng quan.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  async function handleExportCsv() {
    setExporting(true);
    try {
      await api.downloadCsv();
      notify?.('Đã tải xuống báo cáo hồ sơ CSV.');
    } catch (err) {
      notify?.(err instanceof ApiError ? err.message : 'Không thể xuất tệp CSV.', 'error');
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-14 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
        <div className="h-24 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-72 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
          <div className="lg:col-span-4 h-72 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
        </div>
        <div className="h-64 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
        {error || 'Không có dữ liệu tổng quan.'}
      </div>
    );
  }

  const {
    summary,
    charts,
    flaggedDossiers,
    upcomingDeadlines,
    recentVersions,
    recentRequests = [],
  } = data;

  const approvedPct =
    summary.totalDossiers > 0 ? Math.round((summary.approvedCount / summary.totalDossiers) * 100) : 0;
  const compliancePct =
    summary.totalDossiers > 0
      ? Math.round(
          ((summary.totalDossiers - summary.flaggedDossierCount) / summary.totalDossiers) * 100,
        )
      : 100;

  const pendingRequests = summary.pendingRequestsCount ?? 0;
  const totalRequests = summary.totalRequests ?? 0;
  const newRequests = summary.newRequestsCount ?? 0;
  const reviewingRequests = summary.reviewingRequestsCount ?? 0;
  const totalRevenueVnd = summary.totalEstimatedRevenueVnd ?? 0;
  const requestsByStatus = charts.requestsByStatus ?? [];

  return (
    <div className="space-y-5">
      {/* Compact Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Xin chào, {userName}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {summary.totalSourceWords.toLocaleString('vi-VN')} từ nguồn · {summary.totalLanguages}{' '}
            ngôn ngữ · {summary.totalVersions} phiên bản dịch ·{' '}
            <button
              type="button"
              onClick={onOpenUrgentDossiers}
              className="font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
            >
              {summary.urgentCount} hồ sơ gấp
            </button>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Đang xuất...' : 'Xuất CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Hộp thư ({pendingRequests})</span>
          </button>
          <button
            type="button"
            onClick={onCreateDossier}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo hồ sơ</span>
          </button>
        </div>
      </div>

      {/* Unified 4-KPI Strip (single flat hairline bar) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <button
          type="button"
          onClick={() => onNavigate('requests')}
          className="p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer rounded-tl-xl"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Yêu cầu chờ xử lý
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                pendingRequests > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {pendingRequests}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              / {totalRequests} tổng
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {newRequests} mới · {reviewingRequests} đang xem
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('requests')}
          className="p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer border-l lg:border-l-0 border-slate-200 dark:border-slate-800"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Giá trị báo giá dự kiến
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#1E3A5F] dark:text-[#8DC0EE] truncate">
            {formatVnd(totalRevenueVnd)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.quotedRequestsCount ?? 0} đã báo giá · {summary.conversionRatePct ?? 0}% chuyển đổi
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dossiers')}
          className="p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Hồ sơ dịch thuật
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {summary.totalDossiers}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {summary.activeCount} đang xử lý
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {approvedPct}% đã duyệt · {summary.totalEstimatedHours} giờ công
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('constraints')}
          className="p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer border-l lg:border-l-0 border-slate-200 dark:border-slate-800 rounded-br-xl"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tuân thủ quy tắc
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                compliancePct < 80
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {compliancePct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {summary.activeViolationCount} lỗi
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.totalConstraints} quy tắc đang áp dụng
          </div>
        </button>
      </section>

      {/* Balanced 2-Column Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nhịp độ biên dịch 7 ngày gần nhất
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Theo dõi số từ và số phiên bản dịch được lưu theo từng ngày
              </p>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setActivityMetric('words')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  activityMetric === 'words'
                    ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Số từ
              </button>
              <button
                type="button"
                onClick={() => setActivityMetric('versions')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  activityMetric === 'versions'
                    ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Phiên bản
              </button>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={charts.activity7Days}
                margin={{ top: 6, right: 10, left: -14, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="dashMetricGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(148,163,184,0.2)"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={activityMetric === 'words'}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: 8,
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown) => [
                    activityMetric === 'words'
                      ? `${Number(value).toLocaleString('vi-VN')} từ`
                      : `${value} phiên bản`,
                    activityMetric === 'words' ? 'Khối lượng' : 'Phiên bản',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey={activityMetric}
                  stroke="#1E3A5F"
                  strokeWidth={2}
                  fill="url(#dashMetricGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Phân bổ</h2>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
              {(
                [
                  { id: 'status', label: 'Hồ sơ' },
                  { id: 'requests', label: 'Yêu cầu' },
                  { id: 'domain', label: 'Lĩnh vực' },
                ] as Array<{ id: DistTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDistTab(t.id)}
                  className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    distTab === t.id
                      ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {distTab === 'status' && (
            <>
              <div className="h-[155px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.byStatus.filter((i) => i.count > 0)}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={42}
                      outerRadius={66}
                      paddingAngle={2}
                    >
                      {charts.byStatus
                        .filter((i) => i.count > 0)
                        .map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={STATUS_COLORS[entry.status] ?? '#64748b'}
                            stroke="transparent"
                          />
                        ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: 8,
                        color: '#f8fafc',
                        fontSize: 12,
                      }}
                      formatter={(value: unknown) => [`${value} hồ sơ`, 'Số lượng']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {charts.byStatus.map((item) => (
                  <div key={item.status} className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      {item.label}
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {distTab === 'requests' && (
            <div className="h-[220px] w-full">
              {requestsByStatus.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={requestsByStatus}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={98}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: 8,
                        color: '#f8fafc',
                        fontSize: 12,
                      }}
                      formatter={(value: unknown) => [`${value} yêu cầu`, 'Số lượng']}
                    />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={18}>
                      {requestsByStatus.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={REQUEST_BAR_COLORS[entry.status] ?? '#2B5B84'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="py-12 text-center text-xs text-slate-500">Chưa có yêu cầu.</p>
              )}
            </div>
          )}

          {distTab === 'domain' && (
            <div className="h-[220px] w-full">
              {charts.byDomain.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={charts.byDomain}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={88}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: 'none',
                        borderRadius: 8,
                        color: '#f8fafc',
                        fontSize: 12,
                      }}
                      formatter={(value: unknown) => [
                        `${Number(value).toLocaleString('vi-VN')} từ`,
                        'Khối lượng',
                      ]}
                    />
                    <Bar dataKey="words" fill="#2B5B84" radius={[0, 4, 4, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="py-12 text-center text-xs text-slate-500">Chưa có dữ liệu.</p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Tabbed Action Queue + Quick Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 pt-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1 overflow-x-auto pb-3">
              {(
                [
                  { id: 'requests', label: `Yêu cầu (${recentRequests.length})` },
                  { id: 'flagged', label: `Lỗi hạn chế (${flaggedDossiers.length})` },
                  { id: 'deadlines', label: `Hạn gần nhất (${upcomingDeadlines.length})` },
                  { id: 'versions', label: `Phiên bản mới (${recentVersions.length})` },
                ] as Array<{ id: QueueTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setQueueTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    queueTab === tab.id
                      ? 'bg-[#1E3A5F] text-white dark:bg-[#2B5B84]'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  queueTab === 'requests'
                    ? 'requests'
                    : queueTab === 'flagged'
                      ? 'constraints'
                      : queueTab === 'versions'
                        ? 'versions'
                        : 'dossiers',
                )
              }
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline whitespace-nowrap pb-3 cursor-pointer"
            >
              Xem tất cả →
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 px-5 flex-1">
            {queueTab === 'requests' &&
              (recentRequests.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Chưa có yêu cầu nào từ cổng khách hàng.
                </p>
              ) : (
                recentRequests.map((reqItem) => (
                  <button
                    key={reqItem.id}
                    type="button"
                    onClick={() => onNavigate('requests')}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                          {reqItem.trackingCode}
                        </span>
                        <span className={`font-medium ${REQUEST_STATUS_COLORS[reqItem.status]}`}>
                          {REQUEST_STATUS_LABELS[reqItem.status]}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            reqItem.hasReply
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          <MessageSquare className="w-3 h-3" />
                          {reqItem.hasReply ? 'Đã phản hồi' : 'Chưa phản hồi'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {reqItem.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {reqItem.customerName} · {reqItem.pairLabel}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatVnd(reqItem.estimatedFeeVnd)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {reqItem.wordCount} từ
                      </div>
                    </div>
                  </button>
                ))
              ))}

            {queueTab === 'flagged' &&
              (flaggedDossiers.length === 0 ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Toàn bộ bản dịch hiện hành đều đạt quy tắc.</span>
                </div>
              ) : (
                flaggedDossiers.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenDossier(item.id)}
                    className="w-full py-3.5 text-left flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{item.code}</span> · {item.versionNumber} ·{' '}
                          {item.pairLabel}
                        </div>
                        <div className="mt-0.5 text-xs text-red-700 dark:text-red-400">
                          {item.topTitle}: {item.topMessage}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-medium text-red-700 dark:text-red-400 shrink-0">
                      {item.violationCount} lỗi
                    </span>
                  </button>
                ))
              ))}

            {queueTab === 'deadlines' &&
              upcomingDeadlines.map((item) => {
                const remaining = daysUntil(item.deadline);
                const dueLabel =
                  remaining < 0
                    ? `Quá hạn ${Math.abs(remaining)} ngày`
                    : remaining === 0
                      ? 'Hôm nay'
                      : `Còn ${remaining} ngày`;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenDossier(item.id)}
                    className="w-full py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{item.code}</span> ·{' '}
                        <span className={PRIORITY_TEXT_COLORS[item.priority]}>
                          {PRIORITY_LABELS[item.priority]}
                        </span>{' '}
                        ·{' '}
                        <span className={STATUS_TEXT_COLORS[item.status]}>
                          {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDateTime(item.deadline)}
                      </div>
                      <div
                        className={`text-xs ${
                          remaining <= 1
                            ? 'text-red-700 dark:text-red-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {dueLabel}
                      </div>
                    </div>
                  </button>
                );
              })}

            {queueTab === 'versions' &&
              recentVersions.map((ver) => (
                <button
                  key={ver.id}
                  type="button"
                  onClick={() => onOpenDossier(ver.dossierId)}
                  className="w-full py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {ver.versionNumber}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {ver.dossierTitle}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {ver.changeNote}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-xs font-medium ${VERSION_STATUS_COLORS[ver.status]}`}>
                      {VERSION_STATUS_LABELS[ver.status]}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {formatDateTime(ver.createdAt)}
                    </div>
                  </div>
                </button>
              ))}
          </div>
        </section>

        <section className="lg:col-span-4 p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Thao tác nhanh
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('translator')}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                <span>Dịch nhanh</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('languages')}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Globe2 className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                <span>Ngôn ngữ</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                <span>Phân tích</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('versions')}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                <span>So sánh diff</span>
              </button>
              {userRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => onNavigate('users')}
                  className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                  <span>Tài khoản</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('api-docs')}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                <span>API Docs</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
              Cặp ngôn ngữ hoạt động
            </h3>
            <div className="space-y-2">
              {charts.byLanguagePair.slice(0, 5).map((p) => {
                const widthPct =
                  summary.totalDossiers > 0
                    ? Math.max(12, Math.round((p.count / summary.totalDossiers) * 100))
                    : 0;
                return (
                  <div key={p.pair} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {p.pair}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {p.count} hồ sơ
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1E3A5F]/80 dark:bg-[#6BA3D6]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
