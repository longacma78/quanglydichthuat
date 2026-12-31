import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  Info,
  Loader2,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import type { AndroidApkInfo } from '../services/api.ts';

interface DownloadState {
  status: 'idle' | 'downloading' | 'done' | 'error' | 'cancelled';
  loadedBytes: number;
  totalBytes: number | null;
  speedBps: number;
  errorMessage: string;
}

interface InstallAppButtonProps {
  variant?: 'hero' | 'menu' | 'sidebar';
  onBeforeOpen?: () => void;
}

const INITIAL_DL: DownloadState = {
  status: 'idle',
  loadedBytes: 0,
  totalBytes: null,
  speedBps: 0,
  errorMessage: '',
};

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSpeed(bps: number): string {
  if (!bps || bps <= 0) return '—';
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

function formatEta(remainingBytes: number, speedBps: number): string {
  if (remainingBytes <= 0 || speedBps <= 0) return '';
  const seconds = Math.ceil(remainingBytes / speedBps);
  if (seconds < 60) return `còn ~${seconds} giây`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `còn ~${mins}p${secs > 0 ? `${secs}s` : ''}`;
}

export function InstallAppButton({ variant = 'hero', onBeforeOpen }: InstallAppButtonProps) {
  const {
    isInstallable,
    isInstalled,
    installPhase,
    isIOS,
    isAndroid,
    isInIframe,
    isInAppBrowser,
    install,
  } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [apkInfo, setApkInfo] = useState<AndroidApkInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [showAdminNote, setShowAdminNote] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [dl, setDl] = useState<DownloadState>(INITIAL_DL);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/app/android-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { data?: AndroidApkInfo } | null) => {
        if (active && payload?.data) {
          setApkInfo(payload.data);
        }
      })
      .catch(() => {
        // Ignore network errors when offline
      });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  async function refreshApkInfo() {
    setLoadingInfo(true);
    try {
      const res = await fetch('/api/app/android-info');
      if (res.ok) {
        const payload = (await res.json()) as { data?: AndroidApkInfo };
        if (payload?.data) setApkInfo(payload.data);
      }
    } catch {
      // Ignore network errors
    } finally {
      setLoadingInfo(false);
    }
  }

  function openModal() {
    onBeforeOpen?.();
    setModalOpen(true);
    void refreshApkInfo();
  }

  function closeModal() {
    if (dl.status === 'downloading') {
      abortRef.current?.abort();
      setDl((prev) => ({ ...prev, status: 'cancelled' }));
    }
    setModalOpen(false);
  }

  function cancelDownload() {
    abortRef.current?.abort();
    setDl((prev) => ({ ...prev, status: 'cancelled', speedBps: 0 }));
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

  async function startApkDownload() {
    if (!apkInfo?.available || !apkInfo.downloadUrl) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setDl({
      status: 'downloading',
      loadedBytes: 0,
      totalBytes: apkInfo.sizeBytes ?? null,
      speedBps: 0,
      errorMessage: '',
    });

    const startTime = performance.now();

    try {
      const res = await fetch(apkInfo.downloadUrl, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Máy chủ trả về lỗi HTTP ${res.status}.`);
      }

      const headerLen = res.headers.get('content-length');
      const totalBytes =
        headerLen && /^\d+$/.test(headerLen) && Number(headerLen) > 0
          ? Number(headerLen)
          : apkInfo.sizeBytes ?? null;

      if (!res.body) {
        const blob = await res.blob();
        const finalSize = blob.size;
        triggerBlobSave(blob, apkInfo.fileName);
        setDl({
          status: 'done',
          loadedBytes: finalSize,
          totalBytes: finalSize,
          speedBps: 0,
          errorMessage: '',
        });
        return;
      }

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loadedBytes = 0;
      let lastUpdate = performance.now();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loadedBytes += value.byteLength;
          const now = performance.now();
          if (now - lastUpdate >= 80 || (totalBytes && loadedBytes >= totalBytes)) {
            const elapsedSec = Math.max(0.1, (now - startTime) / 1000);
            setDl({
              status: 'downloading',
              loadedBytes,
              totalBytes,
              speedBps: loadedBytes / elapsedSec,
              errorMessage: '',
            });
            lastUpdate = now;
          }
        }
      }

      const merged = new Uint8Array(loadedBytes);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const blob = new Blob([merged], {
        type: 'application/vnd.android.package-archive',
      });
      triggerBlobSave(blob, apkInfo.fileName);

      setDl({
        status: 'done',
        loadedBytes,
        totalBytes: totalBytes ?? loadedBytes,
        speedBps: 0,
        errorMessage: '',
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setDl((prev) => ({ ...prev, status: 'cancelled', speedBps: 0 }));
        return;
      }
      setDl((prev) => ({
        ...prev,
        status: 'error',
        speedBps: 0,
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Không thể tải tệp APK. Vui lòng thử lại hoặc dùng liên kết dự phòng.',
      }));
    }
  }

  function triggerBlobSave(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function handleWebAppInstall() {
    await install();
  }

  const hasRealApk = Boolean(apkInfo?.available && apkInfo.downloadUrl);
  const label = 'Tải APK';
  const percent =
    dl.totalBytes && dl.totalBytes > 0
      ? Math.min(100, Math.round((dl.loadedBytes / dl.totalBytes) * 100))
      : null;
  const remainingBytes =
    dl.totalBytes && dl.totalBytes > dl.loadedBytes ? dl.totalBytes - dl.loadedBytes : 0;
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  let triggerButton;
  if (variant === 'menu') {
    triggerButton = (
      <button
        type="button"
        onClick={openModal}
        className="flex items-center gap-2 w-full text-left px-3 py-2 text-sm font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>
    );
  } else if (variant === 'sidebar') {
    triggerButton = (
      <button
        type="button"
        onClick={openModal}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#1E3A5F] dark:text-[#9AC6ED] bg-[#1E3A5F]/5 hover:bg-[#1E3A5F]/10 dark:bg-[#2B5B84]/15 dark:hover:bg-[#2B5B84]/25 rounded-lg transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </button>
    );
  } else {
    triggerButton = (
      <button
        type="button"
        onClick={openModal}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-white/15 hover:bg-white/25 border border-white/30 backdrop-blur-sm rounded-lg transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <>
      {triggerButton}

      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="android-install-title"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#1E3A5F] to-[#2B5B84] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="android-install-title"
                    className="font-display text-base font-semibold leading-snug"
                  >
                    Tải APK — Android & iOS
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Chọn phiên bản thiết bị để tải tệp .APK thật hoặc cài đặt trực tiếp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Warn clearly when inside an embedded preview iframe */}
              {isInIframe && !hasRealApk && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Bạn đang mở trong khung xem trước</span>
                  </div>
                  <p className="leading-relaxed">
                    Trình duyệt <strong>không cho phép cài đặt ứng dụng</strong> từ khung xem trước.
                    Hãy mở trang web ra tab Chrome mới (hoặc trên điện thoại) để cài đặt thật.
                  </p>
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2"
                  >
                    <span>Mở trang ở tab mới</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Section 1: Android (.APK) */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  hasRealApk
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0C1118]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                    <FileArchive className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <span>Android</span>
                  </span>
                  {loadingInfo ? (
                    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Đang kiểm tra tệp...
                    </span>
                  ) : hasRealApk ? (
                    <span className="text-xs font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-300">
                      {apkInfo?.sizeBytes ? formatFileSize(apkInfo.sizeBytes) : 'Chưa rõ dung lượng'}
                    </span>
                  ) : (
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                      Chưa gắn tệp .APK
                    </span>
                  )}
                </div>

                {hasRealApk && apkInfo?.downloadUrl ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131A24] px-3 py-2.5 text-xs flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                          {apkInfo.fileName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {apkInfo.sizeBytes
                            ? `Dung lượng: ${formatFileSize(apkInfo.sizeBytes)}`
                            : 'Dung lượng sẽ hiện khi bắt đầu tải'}
                          {apkInfo.updatedAt
                            ? ` · Cập nhật ${new Date(apkInfo.updatedAt).toLocaleDateString('vi-VN')}`
                            : ''}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 shrink-0">
                        {apkInfo.source === 'external' ? 'HTTPS' : 'Máy chủ'}
                      </span>
                    </div>

                    {dl.status === 'downloading' && (
                      <div className="rounded-lg border border-[#1E3A5F]/25 dark:border-[#2B5B84]/50 bg-white dark:bg-[#131A24] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            Đang tải xuống tệp...
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                            {percent !== null ? `${percent}%` : formatFileSize(dl.loadedBytes)}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full bg-[#1E3A5F] dark:bg-[#4A8BC2] transition-all duration-150 ${
                              percent === null ? 'w-1/2 animate-pulse' : ''
                            }`}
                            style={percent !== null ? { width: `${percent}%` } : undefined}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>
                            {formatFileSize(dl.loadedBytes)}
                            {dl.totalBytes ? ` / ${formatFileSize(dl.totalBytes)}` : ''}
                          </span>
                          <span>
                            {formatSpeed(dl.speedBps)}
                            {dl.totalBytes && remainingBytes > 0
                              ? ` · ${formatEta(remainingBytes, dl.speedBps)}`
                              : ''}
                          </span>
                        </div>
                        <div className="flex justify-end pt-0.5">
                          <button
                            type="button"
                            onClick={cancelDownload}
                            className="text-[11px] font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            Hủy tải xuống
                          </button>
                        </div>
                      </div>
                    )}

                    {dl.status === 'done' && (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-[#131A24] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Đã tải xong (100%)</span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatFileSize(dl.loadedBytes)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          Tệp <span className="font-mono">{apkInfo.fileName}</span> đã lưu vào thư
                          mục <strong>Tải xuống</strong>. Chạm vào tệp để mở trình cài đặt Android
                          (trình duyệt không tự hiển thị % cài đặt của hệ điều hành).
                        </p>
                      </div>
                    )}

                    {dl.status === 'error' && (
                      <div className="rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p>{dl.errorMessage}</p>
                          <a
                            href={apkInfo.downloadUrl}
                            download={apkInfo.fileName}
                            className="underline font-medium inline-block"
                          >
                            Tải trực tiếp bằng trình duyệt
                          </a>
                        </div>
                      </div>
                    )}

                    {dl.status === 'cancelled' && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Đã hủy tải xuống ({formatFileSize(dl.loadedBytes)} đã nhận). Nhấn nút bên
                        dưới nếu muốn tải lại từ đầu.
                      </p>
                    )}

                    {dl.status !== 'downloading' && (isAndroid || isInAppBrowser ? (
                      <div className="space-y-2">
                        <a
                          href={apkInfo.downloadUrl}
                          download={apkInfo.fileName}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {`Tải xuống ${apkInfo.fileName}${apkInfo.sizeBytes ? ` (${formatFileSize(apkInfo.sizeBytes)})` : ''}`}
                          </span>
                        </a>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          Tệp sẽ tải qua trình quản lý tải của điện thoại (hiện MB &amp; % trên thanh
                          thông báo). Tải xong hãy chạm <strong>Mở → Cài đặt</strong> (nếu Android
                          hỏi quyền cài nguồn ngoài thì bật cho phép).
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => void startApkDownload()}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {dl.status === 'done' || dl.status === 'error' || dl.status === 'cancelled'
                              ? `Tải lại ${apkInfo.fileName}`
                              : `Tải xuống ${apkInfo.fileName}${apkInfo.sizeBytes ? ` (${formatFileSize(apkInfo.sizeBytes)})` : ''}`}
                          </span>
                        </button>
                        <div className="text-center">
                          <a
                            href={apkInfo.downloadUrl}
                            download={apkInfo.fileName}
                            className="text-[11px] text-slate-500 dark:text-slate-400 hover:underline"
                          >
                            Hoặc tải trực tiếp bằng trình duyệt
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Hệ thống hiện chạy dạng <strong>ứng dụng web</strong> và máy chủ chưa được gắn
                      tệp <span className="font-mono">.apk</span> thật — nên sẽ{' '}
                      <strong>không tải tệp vào thư mục Tải xuống</strong>. Bạn có thể thêm trực
                      tiếp biểu tượng <strong>DịchHồSơ</strong> lên <strong>Màn hình chính</strong>{' '}
                      của điện thoại Android:
                    </p>

                    {installPhase === 'installed' ? (
                      <div className="flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium bg-white dark:bg-[#131A24] border border-emerald-200 dark:border-emerald-900/60 rounded-lg px-3 py-2.5 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          Đã thêm biểu tượng <strong>DịchHồSơ</strong> vào{' '}
                          <strong>Màn hình chính</strong> (không có tệp .apk trong thư mục Tải
                          xuống).
                        </span>
                      </div>
                    ) : installPhase === 'prompting' ? (
                      <div className="flex items-center gap-2 text-xs text-[#1E3A5F] dark:text-[#8DC0EE] font-medium bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2.5">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Đang chờ bạn bấm “Cài đặt” trong hộp thoại của Chrome...</span>
                      </div>
                    ) : installPhase === 'installing' ? (
                      <div className="flex items-center gap-2 text-xs text-[#1E3A5F] dark:text-[#8DC0EE] font-medium bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2.5">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Chrome đang tạo biểu tượng ứng dụng trên Màn hình chính...</span>
                      </div>
                    ) : installPhase === 'pending_check' ? (
                      <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-[#131A24] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2.5 leading-relaxed">
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1E3A5F] dark:text-[#8DC0EE]" />
                        <span>
                          Trình duyệt đã nhận yêu cầu. Hãy kiểm tra{' '}
                          <strong>Màn hình chính / Ngăn ứng dụng</strong> (thường ở trang cuối). Lưu
                          ý sẽ không có tệp <span className="font-mono">.apk</span> trong thư mục
                          Tải xuống.
                        </span>
                      </div>
                    ) : isInstallable && !isInIframe ? (
                      <button
                        type="button"
                        onClick={() => void handleWebAppInstall()}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4" />
                        <span>Thêm vào màn hình chính (không tạo .APK)</span>
                      </button>
                    ) : (
                      <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                        <li>
                          Mở trực tiếp địa chỉ web bằng <strong>Chrome</strong> trên điện thoại
                          Android.
                        </li>
                        <li>
                          Chạm biểu tượng <strong>⋮</strong> (góc trên bên phải Chrome).
                        </li>
                        <li>
                          Chọn <strong>Cài đặt ứng dụng</strong> hoặc{' '}
                          <strong>Thêm vào màn hình chính</strong> (biểu tượng sẽ hiện ngoài màn
                          hình chính).
                        </li>
                      </ol>
                    )}

                    {installPhase === 'dismissed' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bạn đã đóng hộp thoại xác nhận cài đặt. Có thể bấm nút phía trên để thử lại.
                      </p>
                    )}

                    {(isInAppBrowser || (isAndroid && !isInstallable && installPhase === 'idle')) && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">
                        Nếu đang mở trong Zalo / Facebook Messenger, hãy chạm menu <strong>⋯</strong>{' '}
                        → chọn <strong>Mở bằng Chrome</strong> trước rồi mới cài được.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Section 2: iPhone / iPad (iOS) */}
              <div
                className={`rounded-xl border p-4 space-y-2.5 ${
                  isIOS
                    ? 'border-[#1E3A5F]/40 bg-[#1E3A5F]/5 dark:border-[#2B5B84]/60 dark:bg-[#2B5B84]/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0C1118]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    iPhone / iPad (iOS)
                  </span>
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                    Không hỗ trợ .APK
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Hệ điều hành iOS của Apple <strong>không chạy được tệp <span className="font-mono">.apk</span></strong> (chỉ hỗ trợ ứng dụng qua App Store/TestFlight định dạng <span className="font-mono">.ipa</span>). Để dùng DịchHồSơ như ứng dụng trên iPhone/iPad:
                </p>
                <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                  <li>
                    Mở trang web bằng <strong>Safari</strong>.
                  </li>
                  <li>
                    Nhấn <Share2 className="w-3.5 h-3.5 inline -mt-0.5 mx-0.5" />{' '}
                    <strong>Chia sẻ</strong> ở thanh dưới cùng.
                  </li>
                  <li>
                    Chọn <strong>Thêm vào màn hình chính</strong> rồi nhấn <strong>Thêm</strong>.
                  </li>
                </ol>
              </div>

              {/* Section 3: How owner creates & uploads a real APK */}
              {!loadingInfo && !hasRealApk && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdminNote((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>Dành cho chủ dự án: cách tạo & tải lên tệp .APK thật</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform ${showAdminNote ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showAdminNote && (
                    <div className="px-4 pb-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <p>
                        Vì trình duyệt và máy chủ web không tự biên dịch tệp{' '}
                        <span className="font-mono">.apk</span>, bạn cần đóng gói 1 lần từ địa chỉ
                        web này:
                      </p>
                      <ol className="list-decimal list-inside space-y-1.5">
                        <li>
                          Sao chép địa chỉ web công khai (HTTPS) của ứng dụng:
                          <div className="mt-1 flex items-center gap-2">
                            <code className="flex-1 truncate px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono">
                              {typeof window !== 'undefined' ? window.location.origin : ''}
                            </code>
                            <button
                              type="button"
                              onClick={() => void copyOriginUrl()}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                            >
                              {copiedUrl ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  Đã chép
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Chép
                                </>
                              )}
                            </button>
                          </div>
                        </li>
                        <li>
                          Mở{' '}
                          <a
                            href="https://www.pwabuilder.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#1E3A5F] dark:text-[#8DC0EE] underline underline-offset-2 inline-flex items-center gap-0.5"
                          >
                            PWABuilder.com
                            <ExternalLink className="w-3 h-3" />
                          </a>{' '}
                          → dán địa chỉ → tải gói <strong>Android (.APK)</strong> về máy.
                        </li>
                        <li>
                          Đăng nhập Admin → vào <strong>Cài đặt hệ thống → Tệp Android (.APK)</strong>{' '}
                          để tải lên tệp vừa tạo (hoặc dán link tải trực tiếp). Ngay sau đó nút trên
                          web sẽ tự đổi thành <strong>Tải APK</strong> kèm dung lượng MB và thanh %.
                        </li>
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
