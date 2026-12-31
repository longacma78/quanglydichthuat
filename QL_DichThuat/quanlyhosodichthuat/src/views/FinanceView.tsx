import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, Edit3, Plus, Search } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  formatShortDate,
  formatVnd,
  PAYMENT_METHOD_LABELS,
  type CollaboratorItem,
  type CustomerItem,
  type Dossier,
  type FinanceResponse,
  type FinanceTransactionItem,
  type PaymentMethod,
} from '../types/domain.ts';

interface FinanceViewProps {
  refreshKey: number;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function FinanceView({ refreshKey, notify }: FinanceViewProps) {
  const [data, setData] = useState<FinanceResponse>({
    summary: { totalIncome: 0, monthIncome: 0, totalExpense: 0, monthExpense: 0, profit: 0, receivableDebt: 0, count: 0 },
    items: [],
  });
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [collaborators, setCollaborators] = useState<CollaboratorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState<FinanceTransactionItem | null>(null);
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustAmount, setAdjustAmount] = useState<number>(0);

  const [form, setForm] = useState({
    kind: 'income' as 'income' | 'expense',
    category: 'Thanh toán dịch thuật',
    amount: 500000,
    method: 'transfer' as PaymentMethod,
    referenceCode: '',
    dossierId: '',
    customerId: '',
    collaboratorId: '',
    occurredAt: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [txRes, dosRes, custRes, colRes] = await Promise.all([
        api.listTransactions({ kind: kindFilter || undefined, search: search.trim() || undefined }),
        api.listDossiers({ limit: 50 }),
        api.listCustomers(),
        api.listCollaborators(),
      ]);
      setData(txRes);
      setDossiers(dosRes.items);
      setCustomers(custRes);
      setCollaborators(colRes);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải sổ quỹ.', 'error');
    } finally {
      setLoading(false);
    }
  }, [kindFilter, search, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createTransaction({
        ...form,
        dossierId: form.dossierId || null,
        customerId: form.customerId || null,
        collaboratorId: form.collaboratorId || null,
      });
      notify(form.kind === 'income' ? 'Đã lập phiếu thu.' : 'Đã lập phiếu chi.');
      setCreateOpen(false);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể lưu giao dịch.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleAdjust(e: FormEvent) {
    e.preventDefault();
    if (!adjusting) return;
    setSaving(true);
    try {
      await api.adjustTransaction(adjusting.id, {
        amount: adjustAmount,
        notes: adjustNote,
      });
      notify('Đã ghi nhận điều chỉnh có lưu vết nhật ký.');
      setAdjusting(null);
      setAdjustNote('');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể điều chỉnh giao dịch.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Thu chi & công nợ
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Phiếu thu, chi trả cộng tác viên, đối soát công nợ và điều chỉnh có nhật ký.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void api.downloadFinanceCsv().catch(() => notify('Không thể xuất CSV.', 'error'))}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Lập phiếu thu/chi
          </button>
        </div>
      </div>

      {/* Unified 4-KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]">
        <div className="p-4">
          <div className="text-xs text-slate-500">Doanh thu tháng này</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-emerald-700 dark:text-emerald-400">
            {formatVnd(data.summary.monthIncome)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Tổng chi phí</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {formatVnd(data.summary.totalExpense)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Lợi nhuận ròng</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
            {formatVnd(data.summary.profit)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Công nợ phải thu</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-amber-700 dark:text-amber-400">
            {formatVnd(data.summary.receivableDebt)}
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã phiếu, hạng mục, khách hàng..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
          />
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {[
            { id: '', label: 'Tất cả' },
            { id: 'income', label: 'Phiếu thu' },
            { id: 'expense', label: 'Phiếu chi' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                kindFilter === tab.id
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F1520] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Mã</th>
                <th className="px-4 py-2.5">Ngày</th>
                <th className="px-4 py-2.5">Hạng mục</th>
                <th className="px-4 py-2.5">Đối tượng / Hồ sơ</th>
                <th className="px-4 py-2.5">Hình thức</th>
                <th className="px-4 py-2.5 text-right">Số tiền</th>
                <th className="px-4 py-2.5 text-right">Điều chỉnh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Đang tải sổ quỹ...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có giao dịch thu chi nào.
                  </td>
                </tr>
              ) : (
                data.items.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                      {t.code}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                      {formatShortDate(t.occurredAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{t.category}</div>
                      {t.notes && <div className="text-xs text-slate-500 line-clamp-1">{t.notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {t.kind === 'income' ? t.customerName || '—' : t.collaboratorName || t.customerName || '—'}
                      {t.dossierCode && <span className="ml-1.5 font-mono text-slate-400">· {t.dossierCode}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {PAYMENT_METHOD_LABELS[t.method]}
                      {t.status === 'adjusted' && ' · Đã điều chỉnh'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-semibold text-xs ${
                        t.kind === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {t.kind === 'income' ? '+' : '-'}
                      {formatVnd(t.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjusting(t);
                          setAdjustAmount(t.amount);
                          setAdjustNote('');
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        title="Điều chỉnh giao dịch (có ghi nhật ký)"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Tx Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Lập phiếu thu / chi">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Loại phiếu</label>
              <select
                value={form.kind}
                onChange={(e) => {
                  const kind = e.target.value as 'income' | 'expense';
                  setForm({
                    ...form,
                    kind,
                    category: kind === 'income' ? 'Thanh toán dịch thuật' : 'Chi trả cộng tác viên',
                  });
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="income">Phiếu thu</option>
                <option value="expense">Phiếu chi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ngày giao dịch</label>
              <input
                type="date"
                required
                value={form.occurredAt}
                onChange={(e) => setForm({ ...form, occurredAt: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hạng mục *</label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Số tiền (VND) *</label>
              <input
                type="number"
                required
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Phương thức</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Gắn hồ sơ</label>
              <select
                value={form.dossierId}
                onChange={(e) => setForm({ ...form, dossierId: e.target.value })}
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
            {form.kind === 'income' ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Khách hàng</label>
                <select
                  value={form.customerId}
                  onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
                >
                  <option value="">-- Không --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Cộng tác viên</label>
                <select
                  value={form.collaboratorId}
                  onChange={(e) => setForm({ ...form, collaboratorId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
                >
                  <option value="">-- Không --</option>
                  {collaborators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ghi chú</label>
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
              {saving ? 'Đang lưu...' : 'Lưu phiếu'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Modal */}
      <Modal
        open={Boolean(adjusting)}
        onClose={() => setAdjusting(null)}
        title={adjusting ? `Điều chỉnh ${adjusting.code}` : 'Điều chỉnh giao dịch'}
      >
        <form onSubmit={handleAdjust} className="space-y-3 text-sm">
          <p className="text-xs text-slate-500">
            Giao dịch đã xác nhận không bị xóa trực tiếp. Mọi điều chỉnh đều được lưu vết trong Nhật ký hoạt động.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Số tiền mới (VND)</label>
            <input
              type="number"
              required
              min={1}
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Lý do điều chỉnh *</label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdjusting(null)}
              className="px-4 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg cursor-pointer disabled:opacity-60"
            >
              Ghi nhận điều chỉnh
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
