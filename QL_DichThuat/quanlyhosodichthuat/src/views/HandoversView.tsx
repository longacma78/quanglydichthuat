import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  formatShortDate,
  HANDOVER_METHOD_LABELS,
  HANDOVER_STATUS_LABELS,
  type Dossier,
  type HandoverItem,
  type HandoverMethod,
  type HandoverStatus,
} from '../types/domain.ts';

interface HandoversViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function HandoversView({ refreshKey, onOpenDossier, notify }: HandoversViewProps) {
  const [items, setItems] = useState<HandoverItem[]>([]);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printRecord, setPrintRecord] = useState<HandoverItem | null>(null);

  const [form, setForm] = useState({
    dossierId: '',
    receiverName: '',
    receiverContact: '',
    delivererName: '',
    handoverDate: new Date().toISOString().slice(0, 10),
    method: 'email' as HandoverMethod,
    documentsSummary: 'Bản dịch hoàn thiện (.docx / .pdf)',
    conditionNote: 'Đầy đủ, đúng định dạng',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hList, dRes] = await Promise.all([
        api.listHandovers(statusFilter || undefined),
        api.listDossiers({ limit: 50 }),
      ]);
      setItems(hList);
      setDossiers(dRes.items);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải phiếu bàn giao.', 'error');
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
      await api.createHandover(form);
      notify('Đã lập phiếu bàn giao mới.');
      setCreateOpen(false);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tạo phiếu bàn giao.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(id: string, status: HandoverStatus) {
    try {
      await api.updateHandoverStatus(id, status);
      notify(`Đã cập nhật trạng thái: ${HANDOVER_STATUS_LABELS[status]}.`);
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật.', 'error');
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteHandover(id);
      notify('Đã xóa phiếu bàn giao.');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa phiếu.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Bàn giao hồ sơ
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Lập phiếu giao nhận tài liệu, theo dõi xác nhận đã nhận và in phiếu PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Lập phiếu bàn giao
        </button>
      </div>

      <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
        {[
          { id: '', label: 'Tất cả' },
          { id: 'pending', label: 'Chờ bàn giao' },
          { id: 'delivered', label: 'Đã bàn giao' },
          { id: 'confirmed', label: 'Khách đã nhận' },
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
                <th className="px-4 py-2.5">Mã phiếu</th>
                <th className="px-4 py-2.5">Hồ sơ</th>
                <th className="px-4 py-2.5">Người nhận</th>
                <th className="px-4 py-2.5">Ngày giao</th>
                <th className="px-4 py-2.5">Phương thức</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    Đang tải danh sách bàn giao...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Chưa có phiếu bàn giao nào.
                  </td>
                </tr>
              ) : (
                items.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">{h.code}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenDossier(h.dossierId)}
                        className="text-left font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
                      >
                        {h.dossierCode}
                      </button>
                      <div className="text-xs text-slate-500 truncate max-w-[240px]">{h.dossierTitle}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{h.receiverName}</div>
                      <div className="text-slate-500">{h.receiverContact}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500">
                      {formatShortDate(h.handoverDate)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {HANDOVER_METHOD_LABELS[h.method]}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={h.status}
                        onChange={(e) => void handleStatus(h.id, e.target.value as HandoverStatus)}
                        className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118]"
                      >
                        {Object.entries(HANDOVER_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPrintRecord(h)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        title="In phiếu bàn giao"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(h.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        title="Xóa phiếu"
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Lập phiếu bàn giao hồ sơ">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Chọn hồ sơ *</label>
            <select
              required
              value={form.dossierId}
              onChange={(e) => {
                const picked = dossiers.find((d) => d.id === e.target.value);
                setForm({
                  ...form,
                  dossierId: e.target.value,
                  receiverName: picked?.clientName || form.receiverName,
                });
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            >
              <option value="">-- Chọn hồ sơ --</option>
              {dossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Người nhận *</label>
              <input
                required
                value={form.receiverName}
                onChange={(e) => setForm({ ...form, receiverName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Liên hệ (SĐT/Email)</label>
              <input
                value={form.receiverContact}
                onChange={(e) => setForm({ ...form, receiverContact: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ngày bàn giao</label>
              <input
                type="date"
                required
                value={form.handoverDate}
                onChange={(e) => setForm({ ...form, handoverDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Phương thức</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as HandoverMethod })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(HANDOVER_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tài liệu bàn giao *</label>
            <textarea
              required
              rows={2}
              value={form.documentsSummary}
              onChange={(e) => setForm({ ...form, documentsSummary: e.target.value })}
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

      <Modal
        open={Boolean(printRecord)}
        onClose={() => setPrintRecord(null)}
        title={printRecord ? `Phiếu bàn giao ${printRecord.code}` : 'In phiếu bàn giao'}
      >
        {printRecord && (
          <div className="space-y-3 text-xs">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-2 flex justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">PHIẾU BÀN GIAO HỒ SƠ</div>
                <div className="text-slate-500">Hồ sơ: {printRecord.dossierCode} — {printRecord.dossierTitle}</div>
              </div>
              <div className="font-mono text-right text-slate-500">
                <div>{printRecord.code}</div>
                <div>{formatShortDate(printRecord.handoverDate)}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><strong>Người giao:</strong> {printRecord.delivererName}</div>
              <div><strong>Người nhận:</strong> {printRecord.receiverName}</div>
              <div><strong>Hình thức:</strong> {HANDOVER_METHOD_LABELS[printRecord.method]}</div>
              <div><strong>Trạng thái:</strong> {HANDOVER_STATUS_LABELS[printRecord.status]}</div>
            </div>
            <div><strong>Tài liệu:</strong> {printRecord.documentsSummary}</div>
            <div><strong>Tình trạng:</strong> {printRecord.conditionNote}</div>
            <div className="flex justify-end pt-2 print:hidden">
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
