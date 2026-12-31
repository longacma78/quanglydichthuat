import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, RefreshCw, Search } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  daysUntil,
  DOMAIN_LABELS,
  formatShortDate,
  PRIORITY_LABELS,
  PRIORITY_TEXT_COLORS,
  STATUS_LABELS,
  type Dossier,
  type DossierStatus,
} from '../types/domain.ts';

interface KanbanViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  onCreateDossier: () => void;
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const COLUMNS: DossierStatus[] = ['draft', 'pending', 'in_progress', 'review', 'approved'];

export function KanbanView({
  refreshKey,
  onOpenDossier,
  onCreateDossier,
  onChanged,
  notify,
}: KanbanViewProps) {
  const [items, setItems] = useState<Dossier[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<DossierStatus | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listDossiers({ limit: 50, sort: 'deadline_asc' });
      setItems(res.items);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải bảng Kanban.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((d) => {
      if (d.status === 'archived') return false;
      if (priority && d.priority !== priority) return false;
      if (
        q &&
        !d.title.toLowerCase().includes(q) &&
        !d.code.toLowerCase().includes(q) &&
        !d.clientName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, search, priority]);

  const overdueCount = useMemo(
    () =>
      filtered.filter((d) => d.status !== 'approved' && d.deadline && daysUntil(d.deadline) < 0)
        .length,
    [filtered],
  );

  async function moveDossier(id: string, nextStatus: DossierStatus) {
    const current = items.find((d) => d.id === id);
    if (!current || current.status === nextStatus) return;
    setUpdatingId(id);
    setItems((prev) => prev.map((d) => (d.id === id ? { ...d, status: nextStatus } : d)));
    try {
      await api.updateDossier(id, { status: nextStatus });
      notify(`Đã chuyển ${current.code} sang "${STATUS_LABELS[nextStatus]}".`);
      onChanged();
    } catch (err) {
      setItems((prev) => prev.map((d) => (d.id === id ? current : d)));
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái.', 'error');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Bảng công việc Kanban
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Kéo thả hồ sơ giữa các cột hoặc chọn trạng thái để cập nhật tiến độ tức thì.
            {overdueCount > 0 && (
              <span className="ml-2 font-medium text-red-700 dark:text-red-400">
                · {overdueCount} hồ sơ quá hạn
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={onCreateDossier}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tạo hồ sơ
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã, tiêu đề hoặc khách hàng..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] focus:outline-none focus:border-[#1E3A5F] dark:focus:border-[#5D9AD0]"
          />
        </div>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] focus:outline-none"
        >
          <option value="">Tất cả ưu tiên</option>
          <option value="urgent">Khẩn cấp</option>
          <option value="high">Cao</option>
          <option value="medium">Trung bình</option>
          <option value="low">Thấp</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {COLUMNS.map((col) => (
            <div
              key={col}
              className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 items-start">
          {COLUMNS.map((status) => {
            const colItems = filtered.filter((d) => d.status === status);
            const isOver = dragOverStatus === status;
            return (
              <section
                key={status}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStatus !== status) setDragOverStatus(status);
                }}
                onDragLeave={() => {
                  if (dragOverStatus === status) setDragOverStatus(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || draggingId;
                  setDragOverStatus(null);
                  setDraggingId(null);
                  if (id) void moveDossier(id, status);
                }}
                className={`rounded-xl border transition-colors min-h-[320px] flex flex-col ${
                  isOver
                    ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 dark:border-[#5D9AD0] dark:bg-[#2B5B84]/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-[#101620]'
                }`}
              >
                <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {STATUS_LABELS[status]}
                  </span>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {colItems.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2 flex-1">
                  {colItems.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-600">
                      Trống
                    </div>
                  ) : (
                    colItems.map((d) => {
                      const dLeft = d.deadline ? daysUntil(d.deadline) : null;
                      const isOverdue = status !== 'approved' && dLeft !== null && dLeft < 0;
                      const isDueSoon = status !== 'approved' && dLeft !== null && dLeft >= 0 && dLeft <= 2;
                      return (
                        <article
                          key={d.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(d.id);
                            e.dataTransfer.setData('text/plain', d.id);
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStatus(null);
                          }}
                          className={`rounded-lg border p-3 bg-white dark:bg-[#131A24] cursor-grab active:cursor-grabbing transition-colors ${
                            isOverdue
                              ? 'border-red-300 dark:border-red-900/80'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          } ${updatingId === d.id ? 'opacity-60' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onOpenDossier(d.id)}
                              className="font-mono tabular-nums font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
                            >
                              {d.code}
                            </button>
                            <span className={`font-medium ${PRIORITY_TEXT_COLORS[d.priority]}`}>
                              {PRIORITY_LABELS[d.priority]}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenDossier(d.id)}
                            className="mt-1.5 block text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-[#1E3A5F] dark:hover:text-[#8DC0EE] line-clamp-2 cursor-pointer"
                          >
                            {d.title}
                          </button>
                          <div className="mt-2 flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate">{DOMAIN_LABELS[d.domain]}</span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono tabular-nums shrink-0 ${
                                isOverdue
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : isDueSoon
                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                    : ''
                              }`}
                            >
                              {isOverdue && <AlertTriangle className="w-3 h-3" />}
                              {formatShortDate(d.deadline)}
                            </span>
                          </div>
                          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {d.clientName || 'Nội bộ'}
                            </span>
                            <select
                              value={d.status}
                              onChange={(e) => void moveDossier(d.id, e.target.value as DossierStatus)}
                              aria-label={`Đổi trạng thái ${d.code}`}
                              className="text-[11px] bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {COLUMNS.map((c) => (
                                <option key={c} value={c}>
                                  {STATUS_LABELS[c]}
                                </option>
                              ))}
                              <option value="archived">Lưu trữ</option>
                            </select>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
