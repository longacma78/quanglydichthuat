import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import type { CompanySettingsData, User } from '../types/domain.ts';

interface SettingsViewProps {
  user: User;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function SettingsView({ user, notify }: SettingsViewProps) {
  const [form, setForm] = useState<CompanySettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const canEdit = user.role === 'admin';

  useEffect(() => {
    let active = true;
    api
      .getSettings()
      .then((data) => {
        if (active) setForm(data);
      })
      .catch((err) => {
        notify(err instanceof ApiError ? err.message : 'Không thể tải cài đặt.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!form || !canEdit) return;
    setSaving(true);
    try {
      const res = await api.updateSettings(form);
      setForm(res.data);
      notify('Đã lưu cài đặt hệ thống.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể lưu cài đặt.', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading || !form) {
    return <p className="py-10 text-center text-sm text-slate-500">Đang tải cài đặt hệ thống...</p>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-5 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Cài đặt hệ thống
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Thông tin doanh nghiệp, quy tắc đánh mã hồ sơ/báo giá và thông số mặc định.
            {!canEdit && ' (Chỉ Quản trị viên được phép chỉnh sửa.)'}
          </p>
        </div>
        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tên công ty / đơn vị</label>
            <input
              disabled={!canEdit}
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Mã số thuế</label>
            <input
              disabled={!canEdit}
              value={form.taxCode}
              onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Số điện thoại</label>
            <input
              disabled={!canEdit}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Email liên hệ</label>
            <input
              disabled={!canEdit}
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Địa chỉ</label>
            <input
              disabled={!canEdit}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Ngân hàng</label>
            <input
              disabled={!canEdit}
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Số tài khoản</label>
            <input
              disabled={!canEdit}
              value={form.bankAccount}
              onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tiền tố hồ sơ</label>
            <input
              disabled={!canEdit}
              value={form.dossierPrefix}
              onChange={(e) => setForm({ ...form, dossierPrefix: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tiền tố báo giá</label>
            <input
              disabled={!canEdit}
              value={form.quotePrefix}
              onChange={(e) => setForm({ ...form, quotePrefix: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Đơn giá mặc định</label>
            <input
              disabled={!canEdit}
              type="number"
              min={0}
              value={form.defaultRatePerWordVnd}
              onChange={(e) => setForm({ ...form, defaultRatePerWordVnd: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">VAT mặc định (%)</label>
            <input
              disabled={!canEdit}
              type="number"
              min={0}
              max={25}
              value={form.defaultVatPercent}
              onChange={(e) => setForm({ ...form, defaultVatPercent: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Điều khoản mặc định (in trên báo giá / phiếu thu)</label>
          <textarea
            disabled={!canEdit}
            rows={3}
            value={form.termsNote}
            onChange={(e) => setForm({ ...form, termsNote: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
          />
        </div>
      </div>
    </form>
  );
}
