import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Columns3,
  Copy,
  Download,
  Edit3,
  LayoutGrid,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  DOMAIN_LABELS,
  formatDateTime,
  PRIORITY_LABELS,
  PRIORITY_TEXT_COLORS,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
  type Dossier,
  type DossierStatus,
  type Language,
} from '../types/domain.ts';

interface DossiersViewProps {
  languages: Language[];
  refreshKey: number;
  initialSearch?: string;
  initialPriority?: string;
  onConsumeFilters?: () => void;
  onCreate: () => void;
  onOpenDossier: (id: string) => void;
  onEditDossier: (dossier: Dossier) => void;
  onDeleteDossier: (dossier: Dossier) => void;
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

type ViewMode = 'table' | 'kanban' | 'grid';

const STATUS_FILTERS = [
  { key: '', label: 'Tất cả' },
  { key: 'draft', label: 'Bản nháp' },
  { key: 'pending', label: 'Chờ dịch' },
  { key: 'in_progress', label: 'Đang dịch' },
  { key: 'review', label: 'Chờ duyệt' },
  { key: 'approved', label: 'Đã duyệt' },
];

const KANBAN_COLUMNS: Array<{ status: DossierStatus; label: string }> = [
  { status: 'pending', label: 'Chờ dịch' },
  { status: 'in_progress', label: 'Đang dịch' },
  { status: 'review', label: 'Chờ duyệt' },
  { status: 'approved', label: 'Đã duyệt' },
];

export function DossiersView({
  languages,
  refreshKey,
  initialSearch = '',
  initialPriority = '',
  onConsumeFilters,
  onCreate,
  onOpenDossier,
  onEditDossier,
  onDeleteDossier,
  onChanged,
  notify,
}: DossiersViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [items, setItems] = useState<Dossier[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState('');
  const [domain, setDomain] = useState('');
  const [priority, setPriority] = useState(initialPriority);
  const [sourceLangId, setSourceLangId] = useState('');
  const [sort, setSort] = useState('updated_desc');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  useEffect(() => {
    if (initialSearch || initialPriority) {
      if (initialSearch) setSearch(initialSearch);
      if (initialPriority) setPriority(initialPriority);
      setPage(1);
      onConsumeFilters?.();
    }
  }, [initialSearch, initialPriority]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      api
        .listDossiers({
          search: search.trim(),
          status: viewMode === 'kanban' ? '' : status,
          domain,
          priority,
          sourceLangId,
          sort,
          page: viewMode === 'kanban' ? 1 : page,
          limit: viewMode === 'kanban' ? 50 : 12,
        })
        .then((res) => {
          if (!active) return;
          setItems(res.items);
          setTotal(res.pagination.total);
          setTotalPages(res.pagination.totalPages);
          setSelectedIds([]);
        })
        .catch((err) => {
          if (active) {
            setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách hồ sơ.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 120);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, status, domain, priority, sourceLangId, sort, page, refreshKey, viewMode]);

  async function handleExportCsv() {
    try {
      await api.downloadCsv();
      notify('Đã xuất tệp CSV danh sách hồ sơ dịch thuật.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xuất CSV.', 'error');
    }
  }

  async function handleQuickStatus(dossierId: string, nextStatus: DossierStatus) {
    try {
      await api.updateDossier(dossierId, { status: nextStatus });
      notify(`Đã chuyển trạng thái sang "${STATUS_LABELS[nextStatus]}".`);
      onChanged();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể đổi trạng thái.', 'error');
    }
  }

  async function handleDuplicate(dossier: Dossier) {
    try {
      const res = await api.duplicateDossier(dossier.id);
      notify(res.message || 'Đã nhân bản hồ sơ thành công.');
      onChanged();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể nhân bản hồ sơ.', 'error');
    }
  }

  async function handleBulkStatus(nextStatus: DossierStatus) {
    if (selectedIds.length === 0) return;
    setBulkLoading(true);
    try {
      const res = await api.bulkUpdateDossierStatus(selectedIds, nextStatus);
      notify(res.message || 'Đã cập nhật hàng loạt.');
      setSelectedIds([]);
      onChanged();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật hàng loạt.', 'error');
    } finally {
      setBulkLoading(false);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Hồ sơ cần dịch
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Chuyển đổi linh hoạt giữa bảng quản trị, luồng Kanban theo trạng thái và lưới đối chiếu song ngữ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* View mode toggle */}
          <div className="inline-flex items-center p-1 bg-slate-200/75 dark:bg-slate-800/80 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Dạng bảng"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bảng</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Dạng Kanban"
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
              title="Lưới song ngữ"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Song ngữ</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* Status filter tabs (hidden in Kanban since columns represent status) */}
      {viewMode !== 'kanban' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.key || 'all'}
                type="button"
                onClick={() => {
                  setStatus(f.key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  status === f.key
                    ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {total} hồ sơ phù hợp
          </span>
        </div>
      )}

      {/* Search & dropdown filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo mã, tiêu đề, văn bản gốc, khách hàng..."
            className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>
        <select
          value={domain}
          onChange={(e) => {
            setDomain(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        >
          <option value="">Mọi lĩnh vực</option>
          {Object.entries(DOMAIN_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={sourceLangId}
          onChange={(e) => {
            setSourceLangId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        >
          <option value="">Mọi ngôn ngữ nguồn</option>
          {languages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} ({l.code})
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
            className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
          >
            <option value="">Ưu tiên</option>
            {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sắp xếp"
            className="flex-1 min-w-0 px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
          >
            <option value="updated_desc">Mới nhất</option>
            <option value="deadline_asc">Hạn gần</option>
            <option value="priority_desc">Ưu tiên cao</option>
            <option value="title_asc">Tên A–Z</option>
          </select>
        </div>
      </div>

      {/* Bulk action bar (table mode) */}
      {viewMode === 'table' && selectedIds.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-[#1E3A5F] text-white flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium tabular-nums">
            Đã chọn {selectedIds.length} hồ sơ
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => handleBulkStatus('in_progress')}
              className="px-3 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 rounded-md cursor-pointer"
            >
              Chuyển Đang dịch
            </button>
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => handleBulkStatus('review')}
              className="px-3 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 rounded-md cursor-pointer"
            >
              Chuyển Chờ duyệt
            </button>
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => handleBulkStatus('approved')}
              className="px-3 py-1.5 text-xs font-medium bg-white text-[#1E3A5F] hover:bg-slate-100 rounded-md cursor-pointer"
            >
              Đánh dấu Đã duyệt
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 text-xs text-slate-200 hover:text-white cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl">
          {error}
        </div>
      )}

      {/* VIEW 1: TABLE */}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả hồ sơ"
                      checked={items.length > 0 && selectedIds.length === items.length}
                      onChange={toggleSelectAll}
                      className="accent-[#1E3A5F]"
                    />
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Hồ sơ</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ngôn ngữ</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Khối lượng</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-4 whitespace-nowrap">Phiên bản</th>
                  <th className="py-3 px-4 whitespace-nowrap">Hạn</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {loading ? (
                  [1, 2, 3, 4].map((i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-4 px-4" colSpan={8}>
                        <div className="h-5 bg-slate-100 dark:bg-slate-800 rounded w-3/4" />
                      </td>
                    </tr>
                  ))
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 px-4 text-center">
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Chưa tìm thấy hồ sơ dịch thuật phù hợp với bộ lọc hiện tại.
                      </p>
                      <button
                        type="button"
                        onClick={onCreate}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tạo hồ sơ đầu tiên</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  items.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() => onOpenDossier(d.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${d.code}`}
                          checked={selectedIds.includes(d.id)}
                          onChange={() => toggleSelect(d.id)}
                          className="accent-[#1E3A5F]"
                        />
                      </td>
                      <td className="py-3.5 px-4 min-w-[230px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 leading-snug">
                          {d.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{d.code}</span>
                          {' · '}
                          {DOMAIN_LABELS[d.domain]}
                          {' · '}
                          {d.clientName}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-700 dark:text-slate-300">
                        {d.sourceLang?.code.toUpperCase() ?? '?'} →{' '}
                        {d.targetLang?.code.toUpperCase() ?? '?'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums">
                        <div className="text-xs text-slate-800 dark:text-slate-200">
                          {(d.wordCount ?? 0).toLocaleString('vi-VN')} từ
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          ~{d.estimatedHours ?? 0}h
                        </div>
                      </td>
                      <td
                        className="py-3.5 px-4 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={d.status}
                          aria-label={`Đổi trạng thái ${d.code}`}
                          onChange={(e) =>
                            handleQuickStatus(d.id, e.target.value as DossierStatus)
                          }
                          className={`text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 cursor-pointer ${STATUS_TEXT_COLORS[d.status]}`}
                        >
                          {Object.entries(STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k} className="text-slate-900 dark:text-slate-100 bg-white dark:bg-[#131A24]">
                              {label}
                            </option>
                          ))}
                        </select>
                        <div className={`text-[11px] mt-1 pl-1 ${PRIORITY_TEXT_COLORS[d.priority]}`}>
                          {PRIORITY_LABELS[d.priority]}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-800 dark:text-slate-200">
                          {d.activeVersionNumber ?? 'Chưa có'}
                        </div>
                        {(d.violationCount ?? 0) > 0 ? (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{d.violationCount} cảnh báo</span>
                          </div>
                        ) : (
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {d.versionCount ?? 0} bản lưu
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                        <div>{formatDateTime(d.deadline)}</div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                          CN: {formatDateTime(d.updatedAt)}
                        </div>
                      </td>
                      <td
                        className="py-3.5 px-4 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDuplicate(d)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Nhân bản hồ sơ"
                            aria-label={`Nhân bản ${d.code}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditDossier(d)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Sửa hồ sơ"
                            aria-label={`Sửa hồ sơ ${d.code}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDossier(d)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            title="Xóa hồ sơ"
                            aria-label={`Xóa hồ sơ ${d.code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                Trang {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: KANBAN BOARD */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {KANBAN_COLUMNS.map((col, colIndex) => {
            const colItems = items.filter((d) =>
              col.status === 'pending'
                ? d.status === 'pending' || d.status === 'draft'
                : d.status === col.status,
            );
            return (
              <section
                key={col.status}
                className="bg-slate-100/80 dark:bg-[#101620] border border-slate-200/90 dark:border-slate-800 rounded-xl p-3 space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {col.label}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colItems.map((d) => (
                    <article
                      key={d.id}
                      onClick={() => onOpenDossier(d.id)}
                      className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-lg hover:border-[#1E3A5F]/40 dark:hover:border-[#6BA3D6]/50 transition-colors cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{d.code}</span>
                        <span className="font-mono">
                          {d.sourceLang?.code.toUpperCase()} → {d.targetLang?.code.toUpperCase()}
                        </span>
                      </div>
                      <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                        {d.title}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className={PRIORITY_TEXT_COLORS[d.priority]}>
                          {PRIORITY_LABELS[d.priority]}
                        </span>
                        <span className="font-mono tabular-nums">
                          {d.wordCount ?? 0} từ · {formatDateTime(d.deadline)}
                        </span>
                      </div>
                      {(d.violationCount ?? 0) > 0 && (
                        <div className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{d.violationCount} cảnh báo hạn chế</span>
                        </div>
                      )}
                      <div
                        className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={colIndex === 0}
                          onClick={() =>
                            handleQuickStatus(d.id, KANBAN_COLUMNS[colIndex - 1].status)
                          }
                          className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Chuyển về bước trước"
                        >
                          <ArrowLeft className="w-3 h-3" />
                          <span>Lùi</span>
                        </button>
                        <span className="font-mono text-[11px] text-slate-400">
                          {d.activeVersionNumber ?? '—'}
                        </span>
                        <button
                          type="button"
                          disabled={colIndex === KANBAN_COLUMNS.length - 1}
                          onClick={() =>
                            handleQuickStatus(d.id, KANBAN_COLUMNS[colIndex + 1].status)
                          }
                          className="inline-flex items-center gap-1 text-[11px] text-[#1E3A5F] dark:text-[#7BB0E0] hover:underline disabled:opacity-30 cursor-pointer"
                          title="Chuyển sang bước tiếp"
                        >
                          <span>Tiến</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </article>
                  ))}
                  {colItems.length === 0 && (
                    <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                      Không có hồ sơ
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* VIEW 3: BILINGUAL CARD GRID */}
      {viewMode === 'grid' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((d) => (
            <article
              key={d.id}
              onClick={() => onOpenDossier(d.id)}
              className="p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl hover:border-[#1E3A5F]/40 dark:hover:border-[#6BA3D6]/50 transition-colors cursor-pointer space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{d.code}</span> ·{' '}
                    <span className="font-mono">
                      {d.sourceLang?.code.toUpperCase()} → {d.targetLang?.code.toUpperCase()}
                    </span>{' '}
                    · {DOMAIN_LABELS[d.domain]}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {d.title}
                  </h3>
                </div>
                <span className={`text-xs font-medium shrink-0 ${STATUS_TEXT_COLORS[d.status]}`}>
                  {STATUS_LABELS[d.status]}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs leading-relaxed">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0C1118]">
                  <div className="text-[11px] font-medium text-slate-400 mb-1">
                    Bản gốc ({d.sourceLang?.name})
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 line-clamp-3">
                    {d.sourceText}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#1E3A5F]/[0.04] dark:bg-[#2B5B84]/15">
                  <div className="text-[11px] font-medium text-[#1E3A5F] dark:text-[#8DC0EE] mb-1">
                    Bản dịch ({d.activeVersionNumber ?? 'Chưa có'})
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 line-clamp-3">
                    {d.activeTranslatedText || 'Chưa có bản dịch nào. Nhấn để tạo phiên bản v1.0.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="tabular-nums font-mono text-[11px]">
                  {d.wordCount ?? 0} từ · Hạn {formatDateTime(d.deadline)} · CN {formatDateTime(d.updatedAt)}
                </span>
                {(d.violationCount ?? 0) > 0 ? (
                  <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {d.violationCount} cảnh báo
                  </span>
                ) : (
                  <span className="text-emerald-700 dark:text-emerald-400">Đạt quy tắc</span>
                )}
              </div>
            </article>
          ))}
          {items.length === 0 && (
            <div className="lg:col-span-2 p-12 text-center bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500">
              Không tìm thấy hồ sơ nào phù hợp.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
