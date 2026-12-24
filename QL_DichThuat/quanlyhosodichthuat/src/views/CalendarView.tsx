import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  CALENDAR_TYPE_LABELS,
  formatShortDate,
  type CalendarEventItem,
  type CalendarEventType,
} from '../types/domain.ts';

interface CalendarViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function CalendarView({ refreshKey, onOpenDossier, notify }: CalendarViewProps) {
  const [items, setItems] = useState<CalendarEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    type: 'meeting' as CalendarEventType,
    date: new Date().toISOString().slice(0, 10),
    time: '09:00',
    assigneeName: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listCalendarEvents();
      setItems(list);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải lịch công việc.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const filtered = typeFilter ? items.filter((e) => e.type === typeFilter) : items;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createCalendarEvent(form);
      notify('Đã thêm lịch công việc.');
      setModalOpen(false);
      setForm({ ...form, title: '', notes: '' });
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể thêm lịch.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleDone(ev: CalendarEventItem) {
    if (ev.source !== 'manual') return;
    try {
      await api.updateCalendarEvent(ev.id, { completed: !ev.completed });
      void loadData();
    } catch {
      notify('Không thể cập nhật trạng thái lịch.', 'error');
    }
  }

  async function handleDelete(ev: CalendarEventItem) {
    if (ev.source !== 'manual') return;
    try {
      await api.deleteCalendarEvent(ev.id);
      notify('Đã xóa sự kiện lịch.');
      void loadData();
    } catch {
      notify('Không thể xóa sự kiện.', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Lịch công việc & hạn chót
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Tự động tổng hợp hạn hồ sơ dịch, ngày bàn giao và lịch hẹn do bạn tạo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm lịch hẹn
        </button>
      </div>

      <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 flex-wrap">
        {[
          { id: '', label: 'Tất cả' },
          { id: 'deadline', label: 'Hạn hồ sơ' },
          { id: 'handover', label: 'Bàn giao' },
          { id: 'meeting', label: 'Lịch hẹn' },
          { id: 'reminder', label: 'Nhắc việc' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              typeFilter === tab.id
                ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] divide-y divide-slate-100 dark:divide-slate-800/80">
        {loading ? (
          <p className="py-10 text-center text-xs text-slate-500">Đang tải lịch...</p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Chưa có sự kiện nào.</p>
        ) : (
          filtered.map((ev) => (
            <div key={ev.id} className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
              <div className="flex items-start gap-3 min-w-0">
                <div className="font-mono tabular-nums text-xs text-slate-500 shrink-0 w-24 pt-0.5">
                  <div>{formatShortDate(ev.date)}</div>
                  <div className="text-[11px] text-slate-400">{ev.time}</div>
                </div>
                <div className="min-w-0">
                  <div className={`text-sm font-medium ${ev.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                    {ev.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {CALENDAR_TYPE_LABELS[ev.type]}
                    {ev.dossierCode && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => ev.dossierId && onOpenDossier(ev.dossierId)}
                          className="font-mono text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
                        >
                          {ev.dossierCode}
                        </button>
                      </>
                    )}
                    {ev.notes ? ` · ${ev.notes}` : ''}
                  </div>
                </div>
              </div>
              {ev.source === 'manual' && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void toggleDone(ev)}
                    className="p-1.5 text-slate-400 hover:text-emerald-700 cursor-pointer"
                    title="Đánh dấu xong"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(ev)}
                    className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                    title="Xóa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Thêm lịch hẹn / nhắc việc">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tiêu đề *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Loại</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as CalendarEventType })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="meeting">Lịch hẹn</option>
                <option value="reminder">Nhắc việc</option>
                <option value="deadline">Hạn chót</option>
                <option value="handover">Bàn giao</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ngày *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Giờ</label>
              <input
                type="time"
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              />
            </div>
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
              Lưu lịch
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
