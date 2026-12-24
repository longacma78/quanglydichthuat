import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  FileArchive,
  Info,
  Loader2,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface AndroidApkInfo {
  available: boolean;
  source: 'local' | 'external' | null;
  downloadUrl: string | null;
  fileName: string;
  sizeBytes: number | null;
  updatedAt?: string | null;
}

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
  const { isInstallable, isInstalled, installPhase, isIOS, isAndroid, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [apkInfo, setApkInfo] = useState<AndroidApkInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [showAdminNote, setShowAdminNote] = useState(false);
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
      // Keep confirmation minimal: simply abort ongoing download when closing modal
      abortRef.current?.abort();
      setDl((prev) => ({ ...prev, status: 'cancelled' }));
    }
    setModalOpen(false);
  }

  function cancelDownload() {
    abortRef.current?.abort();
    setDl((prev) => ({ ...prev, status: 'cancelled', speedBps: 0 }));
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

  // Hide only when already running as an installed standalone app AND no APK file is hosted.
  if (isInstalled && !apkInfo?.available) {
    return null;
  }

  const label = 'Tải APK';
  const percent =
    dl.totalBytes && dl.totalBytes > 0
      ? Math.min(100, Math.round((dl.loadedBytes / dl.totalBytes) * 100))
      : null;
  const remainingBytes =
    dl.totalBytes && dl.totalBytes > dl.loadedBytes ? dl.totalBytes - dl.loadedBytes : 0;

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
                    Tải APK & cài đặt trên điện thoại
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Hiện dung lượng tệp và tiến độ tải thực tế trước khi cài đặt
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
              {/* Section 1: Android (.APK) */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  apkInfo?.available && apkInfo.downloadUrl
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0C1118]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                    <FileArchive className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <span>Android (.APK)</span>
                  </span>
                  {loadingInfo ? (
                    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Đang kiểm tra tệp...
                    </span>
                  ) : apkInfo?.available ? (
                    <span className="text-xs font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-300">
                      {apkInfo.sizeBytes ? formatFileSize(apkInfo.sizeBytes) : 'Chưa rõ dung lượng'}
                    </span>
                  ) : (
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                      Chưa có tệp .APK
                    </span>
                  )}
                </div>

                {apkInfo?.available && apkInfo.downloadUrl ? (
                  <div className="space-y-3">
                    {/* File details card */}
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

                    {/* Live download progress */}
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

                    {/* Completed state */}
                    {dl.status === 'done' && (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-[#131A24] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Tải hoàn tất (100%)</span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatFileSize(dl.loadedBytes)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          Tệp <span className="font-mono">{apkInfo.fileName}</span> đã lưu về máy. Mở
                          tệp trong thanh thông báo hoặc thư mục <strong>Tải xuống</strong> để tiến
                          hành <strong>Cài đặt</strong> trên Android (trình duyệt không thể tự hiển
                          thị % cài đặt của hệ điều hành Android).
                        </p>
                      </div>
                    )}

                    {/* Error state */}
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

                    {dl.status !== 'downloading' && (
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
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Hiện máy chủ <strong>chưa đính kèm tệp cài đặt .APK</strong> nên chưa có
                      dung lượng MB hay thanh % tải xuống tệp APK. Bạn vẫn có thể cài phiên bản ứng
                      dụng web (PWA) trực tiếp lên màn hình chính:
                    </p>

                    {installPhase === 'installed' ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium bg-white dark:bg-[#131A24] border border-emerald-200 dark:border-emerald-900/60 rounded-lg px-3 py-2.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>DịchHồSơ đã được cài đặt trên thiết bị của bạn.</span>
                      </div>
                    ) : installPhase === 'prompting' ? (
                      <div className="flex items-center gap-2 text-xs text-[#1E3A5F] dark:text-[#8DC0EE] font-medium bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2.5">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Đang chờ bạn bấm xác nhận “Cài đặt” trong hộp thoại trình duyệt...</span>
                      </div>
                    ) : installPhase === 'installing' ? (
                      <div className="flex items-center gap-2 text-xs text-[#1E3A5F] dark:text-[#8DC0EE] font-medium bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2.5">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Đã xác nhận — trình duyệt đang thêm biểu tượng vào màn hình chính...</span>
                      </div>
                    ) : isInstallable ? (
                      <button
                        type="button"
                        onClick={() => void handleWebAppInstall()}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Cài đặt ứng dụng web (không cần tệp APK)</span>
                      </button>
                    ) : (
                      <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                        <li>
                          Mở trang web bằng <strong>Chrome</strong> trên điện thoại Android.
                        </li>
                        <li>
                          Chạm menu <strong>⋮</strong> (góc trên bên phải trình duyệt).
                        </li>
                        <li>
                          Chọn <strong>Cài đặt ứng dụng</strong> hoặc{' '}
                          <strong>Thêm vào màn hình chính</strong>.
                        </li>
                      </ol>
                    )}

                    {installPhase === 'dismissed' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bạn đã hủy xác nhận cài đặt. Có thể bấm nút phía trên để thử lại bất kỳ lúc nào.
                      </p>
                    )}

                    {isAndroid && !isInstallable && installPhase === 'idle' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Nếu đang mở trong Zalo / Facebook Messenger, hãy chọn “Mở bằng Chrome” trước.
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
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Safari
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  iOS không hỗ trợ cài tệp <span className="font-mono">.apk</span>. Trên iPhone/iPad,
                  mở bằng Safari để thêm thẳng vào màn hình chính:
                </p>
                <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                  <li>
                    Mở trang web này bằng <strong>Safari</strong>.
                  </li>
                  <li>
                    Nhấn biểu tượng <Share2 className="w-3.5 h-3.5 inline -mt-0.5 mx-0.5" />{' '}
                    <strong>Chia sẻ</strong> ở thanh dưới cùng.
                  </li>
                  <li>
                    Chọn <strong>Thêm vào màn hình chính</strong> rồi nhấn <strong>Thêm</strong>.
                  </li>
                </ol>
              </div>

              {/* Section 3: Owner guide to attach real APK file */}
              {!loadingInfo && !apkInfo?.available && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdminNote((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>Cách gắn tệp .APK thật để hiện MB & % tải xuống</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform ${showAdminNote ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showAdminNote && (
                    <div className="px-4 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <p>
                        Đóng gói tệp <span className="font-mono">.apk</span> từ địa chỉ web này (ví
                        dụ bằng <strong>PWABuilder</strong>, <strong>Bubblewrap</strong> hoặc{' '}
                        <strong>Capacitor</strong>), sau đó:
                      </p>
                      <ul className="list-disc list-inside space-y-1">
                        <li>
                          Chép tệp vào{' '}
                          <span className="font-mono">public/downloads/dichhoso.apk</span>, hoặc
                        </li>
                        <li>
                          Khai báo link HTTPS trực tiếp trong biến môi trường{' '}
                          <span className="font-mono">APK_DOWNLOAD_URL</span>.
                        </li>
                      </ul>
                      <p>
                        Ngay khi có tệp thật, hộp thoại sẽ tự hiện dung lượng (MB), thanh tiến độ %,
                        tốc độ tải (MB/s), nút hủy tải và hướng dẫn cài đặt sau khi tải xong.
                      </p>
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
