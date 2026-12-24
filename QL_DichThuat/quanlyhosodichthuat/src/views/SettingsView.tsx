import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Save,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, ApiError, type AndroidApkInfo } from '../services/api.ts';
import type { CompanySettingsData, User } from '../types/domain.ts';

interface SettingsViewProps {
  user: User;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

function formatSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsView({ user, notify }: SettingsViewProps) {
  const [form, setForm] = useState<CompanySettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [apkInfo, setApkInfo] = useState<AndroidApkInfo | null>(null);
  const [apkUrlInput, setApkUrlInput] = useState('');
  const [savingApkUrl, setSavingApkUrl] = useState(false);
  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ loaded: number; total: number } | null>(
    null,
  );
  const [removingApk, setRemovingApk] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canEdit = user.role === 'admin';

  useEffect(() => {
    let active = true;
    Promise.all([api.getSettings(), api.getAndroidAppInfo().catch(() => null)])
      .then(([settings, apk]) => {
        if (!active) return;
        setForm(settings);
        if (apk) {
          setApkInfo(apk);
          setApkUrlInput(apk.externalUrl ?? '');
        }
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

  async function handleApkFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      notify('Vui lòng chọn đúng tệp có đuôi .apk.', 'error');
      return;
    }
    setUploadingApk(true);
    setUploadProgress({ loaded: 0, total: file.size });
    try {
      const res = await api.uploadAndroidApk(file, (loaded, total) => {
        setUploadProgress({ loaded, total });
      });
      setApkInfo(res.data);
      setApkUrlInput('');
      notify(res.message);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải lên tệp APK.', 'error');
    } finally {
      setUploadingApk(false);
      setUploadProgress(null);
    }
  }

  async function handleSaveApkUrl() {
    if (!canEdit) return;
    setSavingApkUrl(true);
    try {
      const updated = await api.updateAndroidApkUrl(apkUrlInput);
      setApkInfo(updated);
      notify(
        apkUrlInput.trim()
          ? 'Đã lưu liên kết tải tệp .APK.'
          : 'Đã gỡ liên kết tải tệp .APK ngoài.',
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Liên kết tải .APK không hợp lệ.', 'error');
    } finally {
      setSavingApkUrl(false);
    }
  }

  async function handleDeleteApk() {
    if (!canEdit) return;
    setRemovingApk(true);
    try {
      const updated = await api.deleteAndroidApk();
      setApkInfo(updated);
      setApkUrlInput('');
      notify('Đã gỡ tệp cài đặt APK khỏi máy chủ.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể gỡ tệp APK.', 'error');
    } finally {
      setRemovingApk(false);
    }
  }

  async function copyOriginUrl() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  }

  if (loading || !form) {
    return <p className="py-10 text-center text-sm text-slate-500">Đang tải cài đặt hệ thống...</p>;
  }

  const uploadPct =
    uploadProgress && uploadProgress.total > 0
      ? Math.min(100, Math.round((uploadProgress.loaded / uploadProgress.total) * 100))
      : 0;

  return (
    <div className="space-y-6 max-w-3xl">
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Cài đặt hệ thống
            </h1>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Thông tin doanh nghiệp, quy tắc đánh mã hồ sơ/báo giá và tệp cài đặt Android (.APK).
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tên công ty / đơn vị
              </label>
              <input
                disabled={!canEdit}
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Mã số thuế
              </label>
              <input
                disabled={!canEdit}
                value={form.taxCode}
                onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Số điện thoại
              </label>
              <input
                disabled={!canEdit}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Email liên hệ
              </label>
              <input
                disabled={!canEdit}
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Địa chỉ
              </label>
              <input
                disabled={!canEdit}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Ngân hàng
              </label>
              <input
                disabled={!canEdit}
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Số tài khoản
              </label>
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tiền tố hồ sơ
              </label>
              <input
                disabled={!canEdit}
                value={form.dossierPrefix}
                onChange={(e) => setForm({ ...form, dossierPrefix: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tiền tố báo giá
              </label>
              <input
                disabled={!canEdit}
                value={form.quotePrefix}
                onChange={(e) => setForm({ ...form, quotePrefix: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Đơn giá mặc định
              </label>
              <input
                disabled={!canEdit}
                type="number"
                min={0}
                value={form.defaultRatePerWordVnd}
                onChange={(e) =>
                  setForm({ ...form, defaultRatePerWordVnd: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                VAT mặc định (%)
              </label>
              <input
                disabled={!canEdit}
                type="number"
                min={0}
                max={25}
                value={form.defaultVatPercent}
                onChange={(e) =>
                  setForm({ ...form, defaultVatPercent: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Điều khoản mặc định (in trên báo giá / phiếu thu)
            </label>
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

      {/* Android APK Distribution Management */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#1E3A5F]/10 dark:bg-[#2B5B84]/25 text-[#1E3A5F] dark:text-[#8DC0EE] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tệp cài đặt Android (.APK)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tải lên tệp .APK thật hoặc gắn link tải trực tiếp để khách hàng tải xuống kèm MB & %.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-medium ${
              apkInfo?.available
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {apkInfo?.available
              ? `Đang phát hành (${formatSize(apkInfo.sizeBytes)})`
              : 'Chưa gắn tệp .APK'}
          </span>
        </div>

        {/* Active APK info */}
        {apkInfo?.available && apkInfo.downloadUrl && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                {apkInfo.fileName} · {formatSize(apkInfo.sizeBytes)}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Nguồn: {apkInfo.source === 'local' ? 'Tải lên trên máy chủ' : 'Liên kết HTTPS ngoài'}
                {apkInfo.updatedAt
                  ? ` · Cập nhật ${new Date(apkInfo.updatedAt).toLocaleString('vi-VN')}`
                  : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={apkInfo.downloadUrl}
                download={apkInfo.fileName}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Tải thử
              </a>
              {canEdit && (
                <button
                  type="button"
                  disabled={removingApk}
                  onClick={() => void handleDeleteApk()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 font-medium cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {removingApk ? 'Đang gỡ...' : 'Gỡ bỏ'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Upload progress */}
        {uploadingApk && uploadProgress && (
          <div className="rounded-lg border border-[#1E3A5F]/25 dark:border-[#2B5B84]/50 p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium">
              <span>Đang tải tệp .APK lên máy chủ...</span>
              <span className="font-mono tabular-nums">{uploadPct}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#1E3A5F] dark:bg-[#4A8BC2] transition-all duration-150"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              {formatSize(uploadProgress.loaded)} / {formatSize(uploadProgress.total)}
            </div>
          </div>
        )}

        {/* Upload / Link controls */}
        {canEdit && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                onChange={(e) => void handleApkFileSelected(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingApk}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                {apkInfo?.source === 'local' ? 'Thay tệp .APK mới' : 'Tải lên tệp .APK'}
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Hỗ trợ tệp .apk thật, tối đa 150 MB (kiểm tra cấu trúc gói tự động).
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  placeholder="Hoặc dán link tải trực tiếp: https://.../DichHoSo.apk"
                  value={apkUrlInput}
                  onChange={(e) => setApkUrlInput(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
                />
              </div>
              <button
                type="button"
                disabled={savingApkUrl}
                onClick={() => void handleSaveApkUrl()}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {savingApkUrl ? 'Đang lưu...' : 'Lưu liên kết'}
              </button>
            </div>
          </div>
        )}

        {/* Guide to generate real APK */}
        <div className="rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            Chưa có tệp .APK? Đóng gói miễn phí từ web này trong ~2 phút:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="px-2 py-1 rounded bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-700 font-mono text-[11px] truncate max-w-full">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </code>
            <button
              type="button"
              onClick={() => void copyOriginUrl()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  Đã chép địa chỉ
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Chép địa chỉ
                </>
              )}
            </button>
            <a
              href="https://www.pwabuilder.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1E3A5F] text-white text-[11px] font-medium hover:bg-[#162C49]"
            >
              <span>Mở PWABuilder</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
