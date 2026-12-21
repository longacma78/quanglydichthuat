import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Eye, EyeOff, Moon, ShieldCheck, Sun } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import type { SetupStatus, User } from '../types/domain.ts';

interface AuthScreenProps {
  onAuthenticated: (user: User, message?: string) => void;
  onBackToCustomer?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function AuthScreen({
  onAuthenticated,
  onBackToCustomer,
  isDark,
  onToggleTheme,
}: AuthScreenProps) {
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [mode, setMode] = useState<'login' | 'register' | 'setup'>('login');

  // Login / Register state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');
  const [seedSampleData, setSeedSampleData] = useState(true);

  // First-run Admin & Customer account setup state
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('');
  const [customerPassword, setCustomerPassword] = useState('');
  const [setupBoth, setSetupBoth] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [showCustomerPassword, setShowCustomerPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getSetupStatus()
      .then((status) => {
        if (!active) return;
        setSetupStatus(status);
        if (!status.adminConfigured) {
          setMode('setup');
        } else {
          setEmail((curr) => curr || status.adminEmail);
        }
      })
      .catch(() => {
        // Keep standard login available
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'setup') {
        if (adminPassword.length < 8) {
          setError('Mật khẩu quản trị (Admin) cần tối thiểu 8 ký tự.');
          setLoading(false);
          return;
        }
        if (adminPassword !== adminPasswordConfirm) {
          setError('Xác nhận mật khẩu quản trị chưa khớp.');
          setLoading(false);
          return;
        }
        if (setupBoth && customerPassword.length < 6) {
          setError('Mật khẩu tài khoản khách hàng cần tối thiểu 6 ký tự.');
          setLoading(false);
          return;
        }
        const res = await api.setupInitialAccounts({
          adminPassword,
          customerPassword: setupBoth ? customerPassword : undefined,
        });
        onAuthenticated(res.data.user, res.message);
      } else if (mode === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.user);
      } else {
        const res = await api.register({
          fullName,
          email,
          password,
          organization: organization || undefined,
          seedSampleData,
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể xác thực. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError('');
    setDemoLoading(true);
    try {
      const res = await api.startDemoSession();
      onAuthenticated(res.user);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thể khởi tạo phiên dùng thử.',
      );
    } finally {
      setDemoLoading(false);
    }
  }

  const showSetupTab = Boolean(setupStatus && !setupStatus.adminConfigured);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0C1118] flex items-stretch">
      {/* Editorial visual column */}
      <div className="hidden lg:flex lg:w-[48%] xl:w-[52%] relative overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/auth_studio_editorial_1797812937918.jpg"
          alt="Bàn làm việc biên dịch với bản thảo song ngữ và từ điển"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/42 to-slate-950/20" />
        <div className="absolute inset-x-0 bottom-0 p-10 xl:p-14 text-white">
          <p className="text-xs font-medium tracking-wide text-slate-300">
            DịchHồSơ · Hệ thống quản lý biên dịch
          </p>
          <h1 className="mt-3 text-3xl xl:text-4xl font-semibold leading-tight text-balance max-w-lg">
            Kiểm soát trọn vẹn từ bản gốc đến từng phiên bản dịch thuật.
          </h1>
          <p className="mt-4 text-sm text-slate-200/90 leading-relaxed max-w-md">
            Quản lý văn bản cần dịch, cặp ngôn ngữ, phân tích độ dài và thuật ngữ, quy tắc hạn chế cùng yêu cầu từ cổng khách hàng trên cùng máy chủ REST API chuẩn MVC.
          </p>
          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-6 max-w-md text-xs text-slate-200">
            <div>
              <div className="font-mono tabular-nums text-lg font-semibold text-white">7</div>
              <div className="mt-0.5 text-slate-300">Collection nghiệp vụ</div>
            </div>
            <div>
              <div className="font-mono tabular-nums text-lg font-semibold text-white">45+</div>
              <div className="mt-0.5 text-slate-300">REST API endpoint</div>
            </div>
            <div>
              <div className="font-mono tabular-nums text-lg font-semibold text-white">RBAC</div>
              <div className="mt-0.5 text-slate-300">Phân quyền Admin / Khách</div>
            </div>
          </div>
        </div>
      </div>

      {/* Authentication panel */}
      <div className="flex-1 flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-14 xl:px-20">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] dark:bg-[#2B5B84] text-white flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                DịchHồSơ
              </span>
            </div>
            {onBackToCustomer && (
              <button
                type="button"
                onClick={onBackToCustomer}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#1E3A5F] dark:hover:text-[#9AC6ED] transition-colors whitespace-nowrap cursor-pointer pl-3 border-l border-slate-200 dark:border-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Trang khách</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto py-8">
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {mode === 'setup'
              ? 'Thiết lập tài khoản Admin & Khách'
              : mode === 'login'
                ? 'Đăng nhập trang quản lý'
                : 'Tạo tài khoản biên dịch mới'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'setup'
              ? 'Đặt mật khẩu riêng lần đầu cho tài khoản Quản trị (Admin) và tài khoản Khách hàng. Mật khẩu được băm an toàn trên máy chủ và khóa bước thiết lập sau khi hoàn tất.'
              : mode === 'login'
                ? 'Đăng nhập bằng tài khoản Quản trị hoặc Biên dịch viên để quản lý hồ sơ và yêu cầu khách hàng.'
                : 'Mỗi tài khoản sở hữu dữ liệu độc lập, được bảo vệ bằng mật khẩu băm an toàn.'}
          </p>

          {/* Segmented control */}
          <div
            className={`mt-6 grid p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 ${
              showSetupTab ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {showSetupTab && (
              <button
                type="button"
                onClick={() => {
                  setMode('setup');
                  setError('');
                }}
                className={`py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'setup'
                    ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Thiết lập đầu
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Đăng ký
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'setup' ? (
              <>
                <div className="p-3.5 rounded-lg bg-slate-100/80 dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Tài khoản Quản trị (Admin):</span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {setupStatus?.adminEmail ?? 'admin@dichhoso.vn'}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Mật khẩu Admin (tối thiểu 8 ký tự)
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Tự đặt mật khẩu Admin mạnh..."
                        autoComplete="new-password"
                        className="w-full pl-3.5 pr-10 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={showAdminPassword ? 'Ẩn mật khẩu Admin' : 'Hiện mật khẩu Admin'}
                      >
                        {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Nhập lại mật khẩu Admin
                    </label>
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={adminPasswordConfirm}
                      onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                      placeholder="Xác nhận lại mật khẩu Admin"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-100/80 dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={setupBoth}
                      onChange={(e) => setSetupBoth(e.target.checked)}
                      className="rounded border-slate-300 accent-[#1E3A5F]"
                    />
                    <span>
                      Tạo luôn tài khoản Khách hàng:{' '}
                      <span className="font-mono">{setupStatus?.customerEmail ?? 'khach@dichhoso.vn'}</span>
                    </span>
                  </label>
                  {setupBoth && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Mật khẩu Khách hàng (tối thiểu 6 ký tự)
                      </label>
                      <div className="relative">
                        <input
                          type={showCustomerPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={customerPassword}
                          onChange={(e) => setCustomerPassword(e.target.value)}
                          placeholder="Đặt mật khẩu riêng cho tài khoản khách"
                          autoComplete="new-password"
                          className="w-full pl-3.5 pr-10 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCustomerPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showCustomerPassword ? 'Ẩn mật khẩu khách' : 'Hiện mật khẩu khách'}
                        >
                          {showCustomerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading || demoLoading}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {loading ? 'Đang khởi tạo...' : 'Hoàn tất thiết lập & vào trang quản trị'}
                </button>
              </>
            ) : (
              <>
                {mode === 'register' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ví dụ: Trần Gia Bảo"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Địa chỉ email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={setupStatus?.adminEmail ?? 'admin@dichhoso.vn'}
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 6 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu của bạn'}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Đơn vị / Nhóm (tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="Ví dụ: Bộ phận Biên dịch Kỹ thuật"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <label className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-400 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={seedSampleData}
                        onChange={(e) => setSeedSampleData(e.target.checked)}
                        className="mt-1 rounded border-slate-300 accent-[#1E3A5F]"
                      />
                      <span>Nạp sẵn hồ sơ, ngôn ngữ, hạn chế và các phiên bản dịch mẫu</span>
                    </label>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading || demoLoading}
                  className="w-full mt-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {loading
                    ? 'Đang xử lý...'
                    : mode === 'login'
                      ? 'Đăng nhập'
                      : 'Đăng ký & mở không gian làm việc'}
                </button>
              </>
            )}
          </form>

          {mode !== 'setup' && setupStatus?.adminConfigured && (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Email quản trị: <span className="font-mono text-slate-700 dark:text-slate-300">{setupStatus.adminEmail}</span>
              {' · '}
              Email khách: <span className="font-mono text-slate-700 dark:text-slate-300">{setupStatus.customerEmail}</span>
            </p>
          )}

          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Muốn trải nghiệm nhanh đầy đủ phân hệ quản trị cùng dữ liệu mẫu?
            </p>
            <button
              type="button"
              onClick={handleDemo}
              disabled={demoLoading || loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-[#131A24] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <span>{demoLoading ? 'Đang tạo dữ liệu mẫu...' : 'Dùng thử ngay với dữ liệu mẫu'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
          Mật khẩu được băm scrypt trên máy chủ; có thể cấu hình qua biến môi trường <span className="font-mono">ADMIN_PASSWORD</span> / <span className="font-mono">CUSTOMER_PASSWORD</span>.
        </p>
      </div>
    </div>
  );
}
