import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Info,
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
}

interface InstallAppButtonProps {
  variant?: 'hero' | 'menu' | 'sidebar';
  onBeforeOpen?: () => void;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function InstallAppButton({ variant = 'hero', onBeforeOpen }: InstallAppButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [apkInfo, setApkInfo] = useState<AndroidApkInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [showAdminNote, setShowAdminNote] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installDone, setInstallDone] = useState(false);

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

  async function handleDirectInstall() {
    setInstalling(true);
    try {
      const accepted = await install();
      if (accepted) {
        setInstallDone(true);
      }
    } finally {
      setInstalling(false);
    }
  }

  // If already running as an installed standalone app and no APK file is hosted, hide the button.
  if (isInstalled && !apkInfo?.available) {
    return null;
  }

  const label = 'Tải APK';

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
          onClick={() => setModalOpen(false)}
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
                    Hỗ trợ tải APK cho Android và cài trực tiếp trên iOS
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0C1118]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-semibold ${
                      apkInfo?.available && apkInfo.downloadUrl
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    Android (.APK)
                  </span>
                  {apkInfo?.available && apkInfo.sizeBytes ? (
                    <span className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                      {formatFileSize(apkInfo.sizeBytes)}
                    </span>
                  ) : null}
                </div>

                {apkInfo?.available && apkInfo.downloadUrl ? (
                  <>
                    <a
                      href={apkInfo.downloadUrl}
                      download={apkInfo.fileName}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Tải về {apkInfo.fileName}</span>
                    </a>
                    <p className="text-xs text-emerald-800/90 dark:text-emerald-300/90 leading-relaxed">
                      Sau khi tải xong, mở tệp <span className="font-mono">.apk</span> và chọn{' '}
                      <strong>Cài đặt</strong> (bật cho phép cài ứng dụng từ trình duyệt nếu Android hỏi).
                    </p>
                  </>
                ) : installDone ? (
                  <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Đã thêm DịchHồSơ vào màn hình chính!</span>
                  </div>
                ) : isInstallable ? (
                  <>
                    <button
                      type="button"
                      disabled={installing}
                      onClick={() => void handleDirectInstall()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {installing ? 'Đang mở trình cài đặt...' : 'Cài đặt ngay trên Android'}
                      </span>
                    </button>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hiện chưa có tệp <span className="font-mono">.apk</span> riêng trên máy chủ — bạn
                      có thể cài trực tiếp ngay để chạy toàn màn hình như app.
                    </p>
                  </>
                ) : (
                  <>
                    <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                      <li>
                        Mở liên kết trang web này bằng <strong>Chrome</strong> trên điện thoại Android.
                      </li>
                      <li>
                        Chạm vào menu <strong>⋮</strong> (góc trên bên phải trình duyệt).
                      </li>
                      <li>
                        Chọn <strong>Cài đặt ứng dụng</strong> hoặc{' '}
                        <strong>Thêm vào màn hình chính</strong>.
                      </li>
                    </ol>
                    {isAndroid && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Nếu đang mở trong Zalo / Facebook Messenger, hãy chọn “Mở bằng Chrome” trước.
                      </p>
                    )}
                  </>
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
                  Hệ điều hành iOS không cho phép cài tệp <span className="font-mono">.apk</span>{' '}
                  (chỉ dành cho Android). Trên iPhone/iPad, cài trực tiếp từ Safari:
                </p>
                <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-decimal list-inside">
                  <li>
                    Mở trang web này bằng trình duyệt <strong>Safari</strong>.
                  </li>
                  <li>
                    Nhấn biểu tượng <Share2 className="w-3.5 h-3.5 inline -mt-0.5 mx-0.5" />{' '}
                    <strong>Chia sẻ</strong> ở thanh công cụ dưới cùng.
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
                      <span>Cách gắn tệp cài đặt .APK thật cho Android</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform ${showAdminNote ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showAdminNote && (
                    <div className="px-4 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <p>
                        Khi bạn đã đóng gói tệp <span className="font-mono">.apk</span> từ địa chỉ
                        web này (ví dụ bằng <strong>PWABuilder</strong>, <strong>Bubblewrap</strong>{' '}
                        hoặc <strong>Capacitor</strong>):
                      </p>
                      <ul className="list-disc list-inside space-y-1">
                        <li>
                          Chép tệp vào{' '}
                          <span className="font-mono">public/downloads/dichhoso.apk</span>, hoặc
                        </li>
                        <li>
                          Khai báo liên kết tải trực tiếp qua biến môi trường{' '}
                          <span className="font-mono">APK_DOWNLOAD_URL</span>.
                        </li>
                      </ul>
                      <p>
                        Sau đó nút tải trong hộp thoại này sẽ tự động chuyển sang tải thẳng tệp{' '}
                        <span className="font-mono">DichHoSo.apk</span>.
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
                onClick={() => setModalOpen(false)}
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
