import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Archive, Building2, Edit3, Plus, RefreshCw, Search, User as UserIcon } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  formatShortDate,
  formatVnd,
  QUOTE_STATUS_LABELS,
  STATUS_LABELS,
  type CustomerDetailData,
  type CustomerItem,
} from '../types/domain.ts';

interface CustomersViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const EMPTY_FORM = {
  type: 'individual' as 'individual' | 'company',
  name: '',
  companyName: '',
  taxCode: '',
  representative: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
};

export function CustomersView({ refreshKey, onOpenDossier, notify }: CustomersViewProps) {
  const [items, setItems] = useState<CustomerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [detail, setDetail] = useState<CustomerDetailData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listCustomers({
        search: search.trim() || undefined,
        type: typeFilter || undefined,
        archived: showArchived,
      });
      setItems(list);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải danh sách khách hàng.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, showArchived, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(item: CustomerItem) {
    setEditing(item);
    setForm({
      type: item.type,
      name: item.name,
      companyName: item.companyName,
      taxCode: item.taxCode,
      representative: item.representative,
      phone: item.phone,
      email: item.email,
      address: item.address,
      notes: item.notes,
    });
    setModalOpen(true);
  }

  async function openDetail(item: CustomerItem) {
    setDetailLoading(true);
    setDetail({ customer: item, dossiers: [], quotes: [], transactions: [], requests: [] });
    try {
      const data = await api.getCustomerDetail(item.id);
      setDetail(data);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải chi tiết khách hàng.', 'error');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateCustomer(editing.id, form);
        notify('Đã cập nhật khách hàng.');
      } else {
        await api.createCustomer(form);
        notify('Đã thêm khách hàng mới.');
      }
      setModalOpen(false);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể lưu khách hàng.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(item: CustomerItem) {
    try {
      await api.updateCustomer(item.id, { archived: !item.archived });
      notify(item.archived ? 'Đã khôi phục khách hàng.' : 'Đã lưu trữ khách hàng.');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái.', 'error');
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await api.syncCustomers();
      notify(res.message || `Đã đồng bộ ${res.data.added} khách hàng.`);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể đồng bộ khách hàng.', 'error');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Quản lý khách hàng
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Hồ sơ cá nhân & doanh nghiệp, lịch sử giao dịch, báo giá và công nợ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Đồng bộ từ hồ sơ
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm khách hàng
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
            placeholder="Tìm tên, công ty, SĐT, email, MST..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] focus:outline-none focus:border-[#1E3A5F]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
        >
          <option value="">Tất cả loại</option>
          <option value="individual">Cá nhân</option>
          <option value="company">Doanh nghiệp</option>
        </select>
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer px-2">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-slate-300"
          />
          Hiện đã lưu trữ
        </label>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F1520] text-xs font-medium text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Mã</th>
                <th className="px-4 py-2.5">Khách hàng</th>
                <th className="px-4 py-2.5">Liên hệ</th>
                <th className="px-4 py-2.5 text-right">Hồ sơ</th>
                <th className="px-4 py-2.5 text-right">Đã thanh toán</th>
                <th className="px-4 py-2.5 text-right">Công nợ</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Đang tải danh sách khách hàng...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có khách hàng. Nhấn “Đồng bộ từ hồ sơ” hoặc “Thêm khách hàng” để bắt đầu.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                      {c.code}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void openDetail(c)}
                        className="flex items-center gap-2 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-[#1E3A5F] dark:hover:text-[#8DC0EE] cursor-pointer"
                      >
                        {c.type === 'company' ? (
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <UserIcon className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div>
                          <div>{c.name}</div>
                          {c.companyName && (
                            <div className="text-xs text-slate-500 font-normal">
                              {c.companyName}
                              {c.taxCode ? ` · MST ${c.taxCode}` : ''}
                            </div>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <div>{c.email || '—'}</div>
                      <div className="font-mono">{c.phone || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                      {c.dossierCount ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatVnd(c.totalPaid ?? 0)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums text-xs ${
                        (c.debtAmount ?? 0) > 0
                          ? 'text-red-700 dark:text-red-400 font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      {formatVnd(c.debtAmount ?? 0)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        title="Chỉnh sửa"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleArchive(c)}
                        className="p-1.5 text-slate-500 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer"
                        title={c.archived ? 'Khôi phục' : 'Lưu trữ'}
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Cập nhật ${editing.code}` : 'Thêm khách hàng mới'}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Loại khách hàng
              </label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as 'individual' | 'company' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="individual">Cá nhân</option>
                <option value="company">Doanh nghiệp / Tổ chức</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Họ tên / Người liên hệ *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tên công ty
              </label>
              <input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Mã số thuế
              </label>
              <input
                value={form.taxCode}
                onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Số điện thoại
              </label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Địa chỉ
            </label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Ghi chú
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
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
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu khách hàng'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.customer.code} — ${detail.customer.name}` : 'Chi tiết khách hàng'}
        size="lg"
      >
        {detail && (
          <div className="space-y-4 text-sm">
            {detailLoading ? (
              <p className="py-6 text-center text-xs text-slate-500">Đang tải lịch sử...</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <strong>Công ty:</strong> {detail.customer.companyName || '—'}
                  </div>
                  <div>
                    <strong>Mã số thuế:</strong> {detail.customer.taxCode || '—'}
                  </div>
                  <div>
                    <strong>Email:</strong> {detail.customer.email || '—'}
                  </div>
                  <div>
                    <strong>Điện thoại:</strong> {detail.customer.phone || '—'}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Hồ sơ dịch liên quan ({detail.dossiers.length})
                  </h4>
                  {detail.dossiers.length === 0 ? (
                    <p className="text-xs text-slate-500">Chưa có hồ sơ gắn với khách hàng này.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      {detail.dossiers.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setDetail(null);
                            onOpenDossier(d.id);
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                        >
                          <span className="truncate">
                            <span className="font-mono text-[#1E3A5F] dark:text-[#8DC0EE] mr-2">
                              {d.code}
                            </span>
                            {d.title}
                          </span>
                          <span className="text-slate-500 shrink-0">
                            {STATUS_LABELS[d.status]} · {formatShortDate(d.deadline)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Báo giá ({detail.quotes.length}) & Giao dịch ({detail.transactions.length})
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {detail.quotes.map((q) => (
                      <div key={q.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span>
                          <span className="font-mono mr-2">{q.code}</span>
                          {q.title} · {QUOTE_STATUS_LABELS[q.status]}
                        </span>
                        <span className="font-mono tabular-nums font-medium">{formatVnd(q.totalAmount)}</span>
                      </div>
                    ))}
                    {detail.transactions.map((t) => (
                      <div key={t.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                        <span>
                          <span className="font-mono mr-2">{t.code}</span>
                          {t.category} · {formatShortDate(t.occurredAt)}
                        </span>
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          +{formatVnd(t.amount)}
                        </span>
                      </div>
                    ))}
                    {detail.quotes.length === 0 && detail.transactions.length === 0 && (
                      <p className="text-slate-500">Chưa có báo giá hoặc giao dịch.</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
