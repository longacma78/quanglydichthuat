import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import { DOMAIN_LABELS, formatVnd, type CollaboratorItem, type DossierDomain } from '../types/domain.ts';

interface CollaboratorsViewProps {
  refreshKey: number;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const EMPTY = {
  name: '',
  phone: '',
  email: '',
  languagePairsText: 'EN → VI',
  domains: ['business'] as DossierDomain[],
  ratePerWordVnd: 500,
  rating: 5,
  status: 'active' as 'active' | 'inactive',
  notes: '',
};

export function CollaboratorsView({ refreshKey, notify }: CollaboratorsViewProps) {
  const [items, setItems] = useState<CollaboratorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CollaboratorItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listCollaborators(search.trim() || undefined);
      setItems(list);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải danh sách cộng tác viên.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  }

  function openEdit(c: CollaboratorItem) {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      languagePairsText: c.languagePairs.join(', '),
      domains: c.domains,
      ratePerWordVnd: c.ratePerWordVnd,
      rating: c.rating,
      status: c.status,
      notes: c.notes,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name,
      phone: form.phone,
      email: form.email,
      languagePairs: form.languagePairsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      domains: form.domains,
      ratePerWordVnd: form.ratePerWordVnd,
      rating: form.rating,
      status: form.status,
      notes: form.notes,
    };
    try {
      if (editing) {
        await api.updateCollaborator(editing.id, payload);
        notify('Đã cập nhật cộng tác viên.');
      } else {
        await api.createCollaborator(payload);
        notify('Đã thêm cộng tác viên mới.');
      }
      setModalOpen(false);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể lưu cộng tác viên.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteCollaborator(id);
      notify('Đã xóa cộng tác viên.');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa cộng tác viên.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Cộng tác viên dịch thuật
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Quản lý cặp ngôn ngữ chuyên môn, bảng giá, đánh giá chất lượng và chi phí đã trả.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm cộng tác viên
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm tên, email hoặc cặp ngôn ngữ..."
          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F1520] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Họ tên / Liên hệ</th>
                <th className="px-4 py-2.5">Ngôn ngữ & Lĩnh vực</th>
                <th className="px-4 py-2.5 text-right">Đơn giá / từ</th>
                <th className="px-4 py-2.5 text-right">Đã chi trả</th>
                <th className="px-4 py-2.5 text-center">Đánh giá</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Đang tải danh sách...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có cộng tác viên nào.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{c.name}</div>
                      <div className="text-xs text-slate-500">
                        {c.email || '—'} {c.phone ? `· ${c.phone}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <div>{c.languagePairs.join(', ') || '—'}</div>
                      <div className="text-slate-500">
                        {c.domains.map((d) => DOMAIN_LABELS[d]).join(', ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                      {formatVnd(c.ratePerWordVnd)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatVnd(c.totalPaid ?? 0)}
                    </td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums text-xs">
                      {c.rating}/5
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.status === 'active' ? 'Đang hợp tác' : 'Tạm ngưng'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(c.id)}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Cập nhật cộng tác viên' : 'Thêm cộng tác viên'}>
        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Họ và tên *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Số điện thoại</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Cặp ngôn ngữ (phân cách bằng dấu phẩy)</label>
              <input
                value={form.languagePairsText}
                onChange={(e) => setForm({ ...form, languagePairsText: e.target.value })}
                placeholder="EN → VI, JA → VI"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Đơn giá (VND/từ)</label>
              <input
                type="number"
                min={0}
                value={form.ratePerWordVnd}
                onChange={(e) => setForm({ ...form, ratePerWordVnd: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Đánh giá (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={form.rating}
                onChange={(e) => setForm({ ...form, rating: Number(e.target.value) || 5 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Trạng thái</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            >
              <option value="active">Đang hợp tác</option>
              <option value="inactive">Tạm ngưng</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
