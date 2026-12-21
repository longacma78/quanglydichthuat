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
  ArrowRight,
  CheckCircle2,
  Code2,
  GitBranch,
  Inbox,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  daysUntil,
  formatDateTime,
  formatRelativeDate,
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
  onOpenDossier: (id: string) => void;
  onNavigate: (route: NavRoute) => void;
  onOpenUrgentDossiers: () => void;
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

export function DashboardView({
  refreshKey,
  userName,
  onOpenDossier,
  onNavigate,
  onOpenUrgentDossiers,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[5, 6, 7, 8].map((i) => (
            <div key={i} className="h-24 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-72 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
          <div className="h-72 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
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
      ? Math.round(((summary.totalDossiers - summary.flaggedDossierCount) / summary.totalDossiers) * 100)
      : 100;

  const totalRequests = summary.totalRequests ?? 0;
  const pendingRequests = summary.pendingRequestsCount ?? 0;
  const newRequests = summary.newRequestsCount ?? 0;
  const reviewingRequests = summary.reviewingRequestsCount ?? 0;
  const repliedRequests = summary.repliedRequestsCount ?? 0;
  const replyRatePct = totalRequests > 0 ? Math.round((repliedRequests / totalRequests) * 100) : 0;
  const conversionRatePct = summary.conversionRatePct ?? 0;
  const totalRevenueVnd = summary.totalEstimatedRevenueVnd ?? 0;
  const requestsByStatus = charts.requestsByStatus ?? [];

  return (
    <div className="space-y-6">
      {/* Manager Operations Hero Banner */}
      <section className="p-6 sm:p-7 rounded-xl bg-gradient-to-br from-[#162C49] via-[#1E3A5F] to-[#264C76] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-sky-200/90">
            Xin chào, {userName} · Trung tâm số liệu & hỗ trợ khách hàng
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
            {pendingRequests > 0 || summary.urgentCount > 0 || summary.flaggedDossierCount > 0
              ? `${pendingRequests} yêu cầu khách đang chờ hỗ trợ, ${summary.urgentCount} hồ sơ gấp và ${summary.flaggedDossierCount} bản dịch cần rà soát.`
              : 'Toàn bộ yêu cầu khách hàng và hồ sơ dịch thuật đang được xử lý ổn định.'}
          </h1>
          <p className="text-sm text-slate-200/85 leading-relaxed">
            Tổng hợp {totalRequests} yêu cầu khách hàng (doanh thu dự kiến {formatVnd(totalRevenueVnd)}), {summary.totalSourceWords.toLocaleString('vi-VN')} từ nguồn trên {summary.totalLanguages} ngôn ngữ và {summary.totalVersions} phiên bản biên dịch lưu vết.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium bg-white text-[#1E3A5F] hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Inbox className="w-4 h-4" />
            <span>Hỗ trợ yêu cầu ({pendingRequests})</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenUrgentDossiers}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white border border-white/25 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Hồ sơ gấp ({summary.urgentCount})</span>
          </button>
        </div>
      </section>

      {/* Row 1 KPI: Customer Requests & Support Performance */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Tiếp nhận yêu cầu & hỗ trợ khách hàng
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline cursor-pointer"
          >
            Mở hộp thư yêu cầu →
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Yêu cầu chờ xử lý
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className={`text-3xl font-semibold font-mono tabular-nums ${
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
            </div>
            <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {newRequests} mới · {reviewingRequests} đang xem xét
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Giá trị báo giá dự kiến
              </div>
              <div className="mt-2 text-2xl sm:text-[26px] font-semibold font-mono tabular-nums text-[#1E3A5F] dark:text-[#8DC0EE] leading-tight">
                {formatVnd(totalRevenueVnd)}
              </div>
            </div>
            <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {summary.quotedRequestsCount ?? 0} đã báo giá · {summary.convertedRequestsCount ?? 0} đã chốt
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tỷ lệ phản hồi khách hàng
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {replyRatePct}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {repliedRequests}/{totalRequests} yêu cầu
                </span>
              </div>
            </div>
            <div className="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1E3A5F] dark:bg-[#60A5FA]"
                style={{ width: `${replyRatePct}%` }}
              />
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tỷ lệ chuyển thành hồ sơ
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {conversionRatePct}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {summary.convertedRequestsCount ?? 0} đã chuyển
                </span>
              </div>
            </div>
            <div className="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                style={{ width: `${conversionRatePct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Row 2 KPI: Translation Operations & Data Processing */}
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
          Xử lý dữ liệu hồ sơ & kiểm soát chất lượng
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 sm:p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tổng số hồ sơ dịch
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.totalDossiers}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {summary.activeCount} đang xử lý · {approvedPct}% duyệt
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Khối lượng từ phân tích
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.totalSourceWords.toLocaleString('vi-VN')}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                từ · {summary.totalEstimatedHours} giờ công
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tuân thủ quy tắc hạn chế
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
                {summary.activeViolationCount} lỗi · {summary.totalConstraints} quy tắc
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Phiên bản lưu vết
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {summary.totalVersions}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                bản dịch · {summary.totalLanguages} ngôn ngữ
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row 1: 7-day Activity + Dossier Status Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Nhịp độ biên dịch 7 ngày gần nhất
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tổng hợp số từ được lưu qua các phiên bản dịch theo từng ngày
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('versions')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline whitespace-nowrap cursor-pointer"
            >
              Xem lịch sử
            </button>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={charts.activity7Days}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="wordsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: 8,
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    name === 'words'
                      ? `${Number(value).toLocaleString('vi-VN')} từ`
                      : `${value} phiên bản`,
                    name === 'words' ? 'Khối lượng' : 'Phiên bản',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="words"
                  stroke="#1E3A5F"
                  strokeWidth={2}
                  fill="url(#wordsAreaGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Phân bổ trạng thái hồ sơ
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tỷ trọng giữa các giai đoạn biên dịch hiện tại
          </p>
          <div className="h-[175px] w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.byStatus.filter((i) => i.count > 0)}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={48}
                  outerRadius={74}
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
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {charts.byStatus.map((item) => (
              <div key={item.status} className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">{item.label}</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Charts Row 2: Domain Word Counts + Customer Request Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Phễu xử lý yêu cầu khách hàng
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Số lượng yêu cầu từ cổng khách theo từng bước điều phối và báo giá
          </p>
          {requestsByStatus.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={requestsByStatus}
                  layout="vertical"
                  margin={{ top: 0, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={108}
                    tick={{ fontSize: 12, fill: '#64748b' }}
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
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={20}>
                    {requestsByStatus.map((entry) => (
                      <Cell key={entry.status} fill={REQUEST_BAR_COLORS[entry.status] ?? '#2B5B84'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">Chưa có yêu cầu khách hàng.</p>
          )}
        </section>

        <section className="lg:col-span-6 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Khối lượng từ theo lĩnh vực
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Thống kê chi tiết từ 7 nhóm nội dung chuyên ngành
          </p>
          {charts.byDomain.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts.byDomain}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={88}
                    tick={{ fontSize: 12, fill: '#64748b' }}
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
                    formatter={(value: unknown) => [`${Number(value).toLocaleString('vi-VN')} từ`, 'Khối lượng']}
                  />
                  <Bar dataKey="words" fill="#2B5B84" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">Chưa có dữ liệu.</p>
          )}
        </section>
      </div>

      {/* Action Queues Row: Customer Support Queue + Flagged Constraints */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Hàng đợi yêu cầu & hỗ trợ khách hàng
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ưu tiên hiển thị các yêu cầu mới và chưa phản hồi cho khách
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('requests')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline whitespace-nowrap cursor-pointer"
            >
              Xử lý tất cả
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
            {recentRequests.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Chưa có yêu cầu nào từ cổng khách hàng.
              </div>
            ) : (
              recentRequests.map((reqItem) => (
                <button
                  key={reqItem.id}
                  type="button"
                  onClick={() => onNavigate('requests')}
                  className="w-full py-3.5 text-left flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                        {reqItem.trackingCode}
                      </span>
                      <span className={`font-medium ${REQUEST_STATUS_COLORS[reqItem.status]}`}>
                        {REQUEST_STATUS_LABELS[reqItem.status]}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          reqItem.hasReply
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        <MessageSquare className="w-3 h-3" />
                        {reqItem.hasReply ? 'Đã phản hồi' : 'Chưa phản hồi'}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {reqItem.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {reqItem.customerName} · {reqItem.organization} · {reqItem.pairLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatVnd(reqItem.estimatedFeeVnd)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {reqItem.wordCount} từ
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatDateTime(reqItem.createdAt)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-6 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Hồ sơ cần rà soát hạn chế
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Phát hiện tự động từ quy tắc độ dài, biến giữ chỗ, từ cấm và thuật ngữ
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('constraints')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline whitespace-nowrap cursor-pointer"
            >
              Mở bộ kiểm tra
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 flex-1">
            {flaggedDossiers.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center text-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
                <p className="text-sm font-medium">Toàn bộ phiên bản hiện hành đều đạt quy tắc.</p>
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
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{item.code}</span> · {item.versionNumber} · {item.pairLabel}
                      </div>
                      <div className="mt-1 text-xs text-red-700 dark:text-red-400">
                        {item.topTitle}: {item.topMessage}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-medium text-red-700 dark:text-red-400 shrink-0">
                    {item.violationCount} lỗi
                  </span>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Row 4: Deadlines, Recent Versions & Language Pairs + Quick Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Hạn hoàn thành gần nhất
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('dossiers')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline cursor-pointer"
            >
              Xem tất cả
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {upcomingDeadlines.map((item) => {
              const remaining = daysUntil(item.deadline);
              const dueLabel =
                remaining < 0
                  ? `Quá hạn ${Math.abs(remaining)} ngày`
                  : remaining === 0
                    ? 'Đến hạn hôm nay'
                    : `Còn ${remaining} ngày`;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenDossier(item.id)}
                  className="w-full py-3 text-left flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
                      className={`mt-0.5 text-xs ${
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
          </div>
        </section>

        <section className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Phiên bản mới cập nhật
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('versions')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline cursor-pointer"
            >
              So sánh diff
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {recentVersions.map((ver) => (
              <button
                key={ver.id}
                type="button"
                onClick={() => onOpenDossier(ver.dossierId)}
                className="w-full py-3 text-left flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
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
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {ver.changeNote}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-xs font-medium ${VERSION_STATUS_COLORS[ver.status]}`}>
                    {VERSION_STATUS_LABELS[ver.status]}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums" title={formatRelativeDate(ver.createdAt)}>
                    {formatDateTime(ver.createdAt)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Cặp ngôn ngữ hoạt động
            </h2>
            <div className="space-y-2.5 text-sm">
              {charts.byLanguagePair.slice(0, 6).map((p) => {
                const widthPct =
                  summary.totalDossiers > 0
                    ? Math.max(12, Math.round((p.count / summary.totalDossiers) * 100))
                    : 0;
                return (
                  <div key={p.pair} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-800 dark:text-slate-200">{p.pair}</span>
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

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Phân tích</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('versions')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Diff bản dịch</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('api-docs')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>API Docs</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
