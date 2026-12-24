import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  formatShortDate,
  PRIORITY_LABELS,
  TICKET_CATEGORY_LABELS,
  TICKET_STATUS_LABELS,
  type Dossier,
  type DossierPriority,
  type SupportTicketItem,
  type TicketCategory,
  type TicketStatus,
} from '../types/domain.ts';

interface TicketsViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function TicketsView({ refreshKey, onOpenDossier, notify }: TicketsViewProps) {
  const [items, setItems] = useState<SupportTicketItem[]>([]);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    dossierId: '',
    customerName: '',
    title: '',
    category: 'revision' as TicketCategory,
    priority: 'medium' as DossierPriority,
    dueDate: '',
    description: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tList, dRes] = await Promise.all([
        api.listTickets(statusFilter || undefined),
        api.listDossiers({ limit: 50 }),
      ]);
      setItems(tList);
      setDossiers(dRes.items);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải danh sách khiếu nại.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createTicket({ ...form, dossierId: form.dossierId || null });
      notify('Đã mở phiếu hỗ trợ / chỉnh sửa.');
      setCreateOpen(false);
      setForm({ dossierId: '', customerName: '', title: '', category: 'revision', priority: 'medium', dueDate: '', description: '' });
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tạo phiếu.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(id: string, status: TicketStatus) {
    try {
      await api.updateTicket(id, { status });
      notify(`Đã chuyển trạng thái: ${TICKET_STATUS_LABELS[status]}.`);
      void loadData();
    } catch {
      notify('Không thể cập nhật trạng thái.', 'error');
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteTicket(id);
      notify('Đã xóa phiếu.');
      void loadData();
    } catch {
      notify('Không thể xóa phiếu.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Khiếu nại & yêu cầu chỉnh sửa
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Theo dõi yêu cầu sửa bản dịch, khiếu nại chất lượng hoặc tiến độ gắn với từng hồ sơ.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tạo phiếu hỗ trợ
        </button>
      </div>

      <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 flex-wrap">
        {[
          { id: '', label: 'Tất cả' },
          { id: 'open', label: 'Mới mở' },
          { id: 'in_progress', label: 'Đang xử lý' },
          { id: 'resolved', label: 'Đã giải quyết' },
          { id: 'closed', label: 'Đã đóng' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F1520] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Mã</th>
                <th className="px-4 py-2.5">Vấn đề & Khách hàng</th>
                <th className="px-4 py-2.5">Phân loại</th>
                <th className="px-4 py-2.5">Ưu tiên</th>
                <th className="px-4 py-2.5">Hạn xử lý</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">Đang tải...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có phiếu hỗ trợ hoặc chỉnh sửa nào.
                  </td>
                </tr>
              ) : (
                items.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">{t.code}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{t.title}</div>
                      <div className="text-xs text-slate-500">
                        {t.customerName}
                        {t.dossierCode && (
                          <>
                            {' · '}
                            <button
                              type="button"
                              onClick={() => t.dossierId && onOpenDossier(t.dossierId)}
                              className="font-mono text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
                            >
                              {t.dossierCode}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {TICKET_CATEGORY_LABELS[t.category]}
                    </td>
                    <td className="px-4 py-3 text-xs">{PRIORITY_LABELS[t.priority]}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                      {t.dueDate ? formatShortDate(t.dueDate) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.status}
                        onChange={(e) => void handleStatus(t.id, e.target.value as TicketStatus)}
                        className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118]"
                      >
                        {Object.entries(TICKET_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(t.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Mở phiếu khiếu nại / chỉnh sửa">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tiêu đề vấn đề *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Khách hàng *</label>
              <input
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hồ sơ liên quan</label>
              <select
                value={form.dossierId}
                onChange={(e) => {
                  const picked = dossiers.find((d) => d.id === e.target.value);
                  setForm({ ...form, dossierId: e.target.value, customerName: picked?.clientName || form.customerName });
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="">-- Không --</option>
                {dossiers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Phân loại</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as TicketCategory })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(TICKET_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hạn xử lý</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Mô tả chi tiết *</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg cursor-pointer disabled:opacity-60"
            >
              Tạo phiếu
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
