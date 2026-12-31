import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRightCircle, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  DOMAIN_LABELS,
  formatShortDate,
  formatVnd,
  QUOTE_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type CustomerItem,
  type DossierDomain,
  type QuoteItem,
  type QuoteStatus,
} from '../types/domain.ts';

interface QuotesViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

function defaultValidUntil(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 14);
  return dt.toISOString().slice(0, 10);
}

export function QuotesView({ refreshKey, onOpenDossier, onChanged, notify }: QuotesViewProps) {
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [printQuote, setPrintQuote] = useState<QuoteItem | null>(null);

  const [form, setForm] = useState({
    customerId: '',
    customerName: '',
    customerEmail: '',
    title: '',
    domain: 'business' as DossierDomain,
    sourceLangCode: 'en',
    targetLangCode: 'vi',
    serviceType: 'standard' as 'standard' | 'urgent' | 'notarized' | 'editing',
    wordCount: 1000,
    pageCount: 0,
    unitRateVnd: 900,
    reviewFee: 0,
    notarizationFee: 0,
    printingFee: 0,
    surcharge: 0,
    discount: 0,
    vatPercent: 8,
    validUntil: defaultValidUntil(),
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [qList, cList] = await Promise.all([
        api.listQuotes({ status: statusFilter || undefined, search: search.trim() || undefined }),
        api.listCustomers(),
      ]);
      setItems(qList);
      setCustomers(cList);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải báo giá.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const effectiveWords = form.wordCount > 0 ? form.wordCount : form.pageCount * 300;
  const translationFee = effectiveWords * form.unitRateVnd;
  const subtotal = Math.max(
    0,
    translationFee +
      form.reviewFee +
      form.notarizationFee +
      form.printingFee +
      form.surcharge -
      form.discount,
  );
  const vatAmount = Math.round((subtotal * form.vatPercent) / 100);
  const totalAmount = subtotal + vatAmount;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createQuote({
        ...form,
        customerId: form.customerId || null,
      });
      notify('Đã tạo báo giá mới.');
      setModalOpen(false);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tạo báo giá.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(id: string, status: QuoteStatus) {
    try {
      await api.updateQuote(id, { status });
      notify(`Đã cập nhật trạng thái: ${QUOTE_STATUS_LABELS[status]}.`);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái.', 'error');
    }
  }

  async function handleConvert(quote: QuoteItem) {
    setConvertingId(quote.id);
    try {
      const res = await api.convertQuote(quote.id);
      notify(res.message || 'Đã chuyển báo giá thành hồ sơ.');
      onChanged();
      void loadData();
      onOpenDossier(res.data.dossier.id);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể chuyển báo giá.', 'error');
    } finally {
      setConvertingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteQuote(id);
      notify('Đã xóa báo giá.');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa báo giá.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Báo giá dịch thuật
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Tính giá chi tiết (phí dịch, công chứng, in ấn, chiết khấu, VAT), in PDF và chuyển thẳng thành hồ sơ.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tạo báo giá
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã báo giá, tiêu đề, khách hàng..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]"
        >
          <option value="">Tất cả trạng thái</option>
          {Object.entries(QUOTE_STATUS_LABELS).map(([k, v]) => (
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
                <th className="px-4 py-2.5">Mã</th>
                <th className="px-4 py-2.5">Nội dung / Khách hàng</th>
                <th className="px-4 py-2.5">Dịch vụ</th>
                <th className="px-4 py-2.5 text-right">Tổng tiền</th>
                <th className="px-4 py-2.5">Hiệu lực</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Đang tải danh sách báo giá...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có báo giá nào.
                  </td>
                </tr>
              ) : (
                items.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">{q.code}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{q.title}</div>
                      <div className="text-xs text-slate-500">
                        {q.customerName} · {q.sourceLangCode.toUpperCase()}→{q.targetLangCode.toUpperCase()} · {DOMAIN_LABELS[q.domain]}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {SERVICE_TYPE_LABELS[q.serviceType]}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-xs text-slate-900 dark:text-slate-100">
                      {formatVnd(q.totalAmount)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                      {formatShortDate(q.validUntil)}
                    </td>
                    <td className="px-4 py-3">
                      {q.status === 'converted' ? (
                        <button
                          type="button"
                          onClick={() => q.linkedDossierId && onOpenDossier(q.linkedDossierId)}
                          className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {q.linkedDossierCode || 'Đã lập hồ sơ'}
                        </button>
                      ) : (
                        <select
                          value={q.status}
                          onChange={(e) => void handleStatus(q.id, e.target.value as QuoteStatus)}
                          className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118]"
                        >
                          <option value="draft">Bản nháp</option>
                          <option value="sent">Đã gửi khách</option>
                          <option value="approved">Đã duyệt</option>
                          <option value="rejected">Từ chối</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {q.status !== 'converted' && (
                        <button
                          type="button"
                          disabled={convertingId === q.id}
                          onClick={() => void handleConvert(q)}
                          className="p-1.5 text-[#1E3A5F] dark:text-[#8DC0EE] hover:opacity-80 cursor-pointer disabled:opacity-50"
                          title="Chuyển thành hồ sơ dịch"
                        >
                          <ArrowRightCircle className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintQuote(q)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        title="Xem & In PDF báo giá"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      {q.status !== 'converted' && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(q.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                          title="Xóa báo giá"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Quote Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Lập báo giá chi tiết" size="lg">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Chọn từ danh bạ khách hàng
              </label>
              <select
                value={form.customerId}
                onChange={(e) => {
                  const picked = customers.find((c) => c.id === e.target.value);
                  setForm({
                    ...form,
                    customerId: e.target.value,
                    customerName: picked ? picked.name : form.customerName,
                    customerEmail: picked ? picked.email : form.customerEmail,
                  });
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="">-- Nhập tay bên cạnh --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tên khách hàng *
              </label>
              <input
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tiêu đề tài liệu / dự án *
              </label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Loại dịch vụ
              </label>
              <select
                value={form.serviceType}
                onChange={(e) =>
                  setForm({ ...form, serviceType: e.target.value as typeof form.serviceType })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(SERVICE_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Lĩnh vực
              </label>
              <select
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value as DossierDomain })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(DOMAIN_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Số từ
              </label>
              <input
                type="number"
                min={0}
                value={form.wordCount}
                onChange={(e) => setForm({ ...form, wordCount: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Đơn giá (VND / từ)
              </label>
              <input
                type="number"
                min={0}
                value={form.unitRateVnd}
                onChange={(e) => setForm({ ...form, unitRateVnd: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Phí công chứng (VND)
              </label>
              <input
                type="number"
                min={0}
                value={form.notarizationFee}
                onChange={(e) => setForm({ ...form, notarizationFee: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Chiết khấu (VND)
              </label>
              <input
                type="number"
                min={0}
                value={form.discount}
                onChange={(e) => setForm({ ...form, discount: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                VAT (%)
              </label>
              <input
                type="number"
                min={0}
                max={25}
                value={form.vatPercent}
                onChange={(e) => setForm({ ...form, vatPercent: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Hiệu lực đến
              </label>
              <input
                type="date"
                required
                value={form.validUntil}
                onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Tạm tính: <strong className="font-mono tabular-nums">{formatVnd(subtotal)}</strong> · VAT ({form.vatPercent}%): <strong className="font-mono tabular-nums">{formatVnd(vatAmount)}</strong>
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums text-[#1E3A5F] dark:text-[#8DC0EE]">
              Tổng: {formatVnd(totalAmount)}
            </span>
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
              {saving ? 'Đang lưu...' : 'Lưu báo giá'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Quote Modal */}
      <Modal
        open={Boolean(printQuote)}
        onClose={() => setPrintQuote(null)}
        title={printQuote ? `Báo giá ${printQuote.code}` : 'In báo giá'}
      >
        {printQuote && (
          <div className="space-y-4 text-sm">
            <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="font-semibold text-base text-slate-900 dark:text-slate-100">
                  DịchHồSơ — Phiếu báo giá
                </div>
                <div className="text-xs text-slate-500">Khách hàng: {printQuote.customerName}</div>
              </div>
              <div className="text-right text-xs font-mono text-slate-500">
                <div>Mã: {printQuote.code}</div>
                <div>Hiệu lực: {formatShortDate(printQuote.validUntil)}</div>
              </div>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span>Phí dịch thuật ({printQuote.wordCount} từ × {formatVnd(printQuote.unitRateVnd)})</span>
                <span className="font-mono tabular-nums">{formatVnd(printQuote.translationFee)}</span>
              </div>
              {printQuote.notarizationFee > 0 && (
                <div className="flex justify-between">
                  <span>Phí công chứng</span>
                  <span className="font-mono tabular-nums">{formatVnd(printQuote.notarizationFee)}</span>
                </div>
              )}
              {printQuote.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Chiết khấu</span>
                  <span className="font-mono tabular-nums">-{formatVnd(printQuote.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>VAT ({printQuote.vatPercent}%)</span>
                <span className="font-mono tabular-nums">{formatVnd(printQuote.vatAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-semibold">
                <span>Tổng thanh toán</span>
                <span className="font-mono tabular-nums text-[#1E3A5F] dark:text-[#8DC0EE]">
                  {formatVnd(printQuote.totalAmount)}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                In / Lưu PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
