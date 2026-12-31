import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import { formatDateTimeSeconds, ROLE_LABELS, type AuditLogItem } from '../types/domain.ts';

interface AuditLogsViewProps {
  refreshKey: number;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const ENTITY_LABELS: Record<string, string> = {
  dossier: 'Hồ sơ dịch',
  customer: 'Khách hàng',
  quote: 'Báo giá',
  transaction: 'Thu chi',
  handover: 'Bàn giao',
  collaborator: 'Cộng tác viên',
  calendar: 'Lịch việc',
  ticket: 'Khiếu nại',
  settings: 'Cài đặt',
};

export function AuditLogsView({ refreshKey, notify }: AuditLogsViewProps) {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityType, setEntityType] = useState('');
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listAuditLogs({
        entityType: entityType || undefined,
        search: search.trim() || undefined,
      });
      setItems(list);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải nhật ký hoạt động.', 'error');
    } finally {
      setLoading(false);
    }
  }, [entityType, search, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Nhật ký hoạt động
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Ghi nhận tự động mọi thao tác quan trọng (chỉ đọc, không thể sửa hoặc xóa từ giao diện).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Làm mới
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm người thực hiện hoặc nội dung..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
          />
        </div>
        <select
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
        >
          <option value="">Tất cả phân hệ</option>
          {Object.entries(ENTITY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F1520] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Thời gian</th>
                <th className="px-4 py-2.5">Người thực hiện</th>
                <th className="px-4 py-2.5">Phân hệ</th>
                <th className="px-4 py-2.5">Nội dung thay đổi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">Đang tải nhật ký...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có bản ghi nhật ký nào. Các thao tác mới sẽ tự động lưu tại đây.
                  </td>
                </tr>
              ) : (
                items.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTimeSeconds(l.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100">{l.actorName}</span>
                      <span className="text-slate-400"> · {ROLE_LABELS[l.actorRole]}</span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {ENTITY_LABELS[l.entityType] ?? l.entityType}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                      {l.summary}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
