import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  Sun,
} from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  USER_ENVIRONMENT_LABELS,
  type SetupStatus,
  type User,
  type UserEnvironment,
} from '../types/domain.ts';

interface AuthScreenProps {
  onAuthenticated: (user: User, message?: string) => void;
  onBackToCustomer?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

const ENV_OPTIONS = Object.entries(USER_ENVIRONMENT_LABELS) as Array<[UserEnvironment, string]>;

export function AuthScreen({
  onAuthenticated,
  onBackToCustomer,
  isDark,
  onToggleTheme,
}: AuthScreenProps) {
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');

  // Login state (opens directly to TK / MK login)
  const [identifier, setIdentifier] = useState('admin1234');
  const [password, setPassword] = useState('');

  // Register state
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regFirstName, setRegFirstName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regEnvironment, setRegEnvironment] = useState<UserEnvironment>('student');
  const [organization, setOrganization] = useState('');
  const [seedSampleData, setSeedSampleData] = useState(true);

  // Forgot / Reset password state
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getSetupStatus()
      .then((status) => {
        if (!active) return;
        setSetupStatus(status);
        setIdentifier((curr) => curr || status.adminUsername || status.adminEmail);
      })
      .catch(() => {
        // Keep standard login available
      });
    return () => {
      active = false;
    };
  }, []);

  function switchMode(next: 'login' | 'register' | 'forgot') {
    setMode(next);
    setError('');
    setSuccessMsg('');
    if (next === 'forgot') {
      setForgotStep('request');
      setForgotIdentifier(identifier);
      setPreviewResetCode('');
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ identifier: identifier.trim(), password });
        onAuthenticated(res.user);
      } else if (mode === 'register') {
        const res = await api.register({
          username: regUsername.trim(),
          password: regPassword,
          lastName: regLastName.trim(),
          firstName: regFirstName.trim(),
          phone: regPhone.trim(),
          email: regEmail.trim(),
          environment: regEnvironment,
          organization: organization.trim() || undefined,
          seedSampleData,
        });
        onAuthenticated(res.user);
      } else if (mode === 'forgot') {
        if (forgotStep === 'request') {
          const res = await api.forgotPassword({
            identifier: forgotIdentifier.trim(),
            email: forgotEmail.trim(),
            phone: forgotPhone.trim() || undefined,
          });
          setPreviewResetCode(res.data.previewCode);
          setResetCode('');
          setForgotStep('verify');
          setSuccessMsg(
            res.message || 'Đã tạo mã xác nhận đặt lại mật khẩu (hiệu lực 10 phút).',
          );
        } else {
          if (newPassword.length < 6) {
            setError('Mật khẩu mới cần tối thiểu 6 ký tự.');
            setLoading(false);
            return;
          }
          if (newPassword !== confirmNewPassword) {
            setError('Xác nhận mật khẩu mới chưa khớp.');
            setLoading(false);
            return;
          }
          const res = await api.resetPassword({
            identifier: forgotIdentifier.trim(),
            email: forgotEmail.trim(),
            resetCode: resetCode.trim(),
            newPassword,
          });
          setIdentifier(forgotIdentifier.trim());
          setPassword('');
          setMode('login');
          setForgotStep('request');
          setPreviewResetCode('');
          setSuccessMsg(
            res.message || 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
          );
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể xác thực. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError('');
    setSuccessMsg('');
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

  const adminTk = setupStatus?.adminUsername ?? 'admin1234';
  const customerTk = setupStatus?.customerUsername ?? 'khach1234';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0C1118] flex items-stretch">
      {/* Editorial visual column */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[50%] relative overflow-hidden bg-slate-900">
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
      <div className="flex-1 flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-12 xl:px-16 overflow-y-auto">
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

        <div className="w-full max-w-lg mx-auto py-8">
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {mode === 'login'
              ? 'Đăng nhập trang quản lý'
              : mode === 'forgot'
                ? 'Khôi phục mật khẩu'
                : 'Đăng ký tài khoản mới'}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'login'
              ? 'Nhập tên tài khoản (TK) hoặc email cùng mật khẩu (MK) đã đăng ký.'
              : mode === 'forgot'
                ? 'Nhập đúng TK, email và số điện thoại đã đăng ký để nhận mã đặt lại mật khẩu. Tài khoản Quản trị vui lòng đổi qua biến môi trường ADMIN_PASSWORD.'
                : 'Điền đầy đủ thông tin để tạo không gian làm việc dịch thuật riêng.'}
          </p>

          {/* Segmented control: Đăng nhập / Đăng ký */}
          {mode !== 'forgot' && (
            <div className="mt-6 grid grid-cols-2 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => switchMode('login')}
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
                onClick={() => switchMode('register')}
                className={`py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Đăng ký
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mt-5 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg"
            >
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'login' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    TK (Tên đăng nhập hoặc Email)
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={`Ví dụ: ${adminTk}`}
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      MK (Mật khẩu)
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu đã đăng ký"
                      autoComplete="current-password"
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

                <button
                  type="submit"
                  disabled={loading || demoLoading}
                  className="w-full mt-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </button>
              </>
            )}

            {mode === 'register' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      TK (Tên đăng nhập)
                    </label>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="VD: nguyenvana"
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      MK (Mật khẩu)
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        autoComplete="new-password"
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
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Họ
                    </label>
                    <input
                      type="text"
                      required
                      value={regLastName}
                      onChange={(e) => setRegLastName(e.target.value)}
                      placeholder="VD: Nguyễn Văn"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Tên
                    </label>
                    <input
                      type="text"
                      required
                      value={regFirstName}
                      onChange={(e) => setRegFirstName(e.target.value)}
                      placeholder="VD: An"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Số điện thoại
                    </label>
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="VD: 0912345678"
                      autoComplete="tel"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="VD: an@gmail.com"
                      autoComplete="email"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Môi trường sử dụng
                  </label>
                  <select
                    value={regEnvironment}
                    onChange={(e) => setRegEnvironment(e.target.value as UserEnvironment)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {ENV_OPTIONS.map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Đơn vị / Trường học / Tổ chức (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="VD: Trường Đại học ABC / Công ty TNHH XYZ"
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

                <button
                  type="submit"
                  disabled={loading || demoLoading}
                  className="w-full mt-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {loading ? 'Đang tạo tài khoản...' : 'Đăng ký & mở không gian làm việc'}
                </button>
              </>
            )}

            {mode === 'forgot' && (
              <>
                {forgotStep === 'request' ? (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        TK (Tên đăng nhập hoặc Email)
                      </label>
                      <input
                        type="text"
                        required
                        value={forgotIdentifier}
                        onChange={(e) => setForgotIdentifier(e.target.value)}
                        placeholder={`VD: ${customerTk}`}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Email đã đăng ký
                      </label>
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Email gắn với tài khoản"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Số điện thoại đã đăng ký (bắt buộc nếu tài khoản có lưu SĐT)
                      </label>
                      <input
                        type="tel"
                        value={forgotPhone}
                        onChange={(e) => setForgotPhone(e.target.value)}
                        placeholder="VD: 0912345678"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{loading ? 'Đang kiểm tra...' : 'Lấy mã xác nhận đặt lại MK'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    {previewResetCode && (
                      <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        <div className="font-medium">
                          Mã xác nhận thử nghiệm (do chưa nối máy chủ email SMTP):
                        </div>
                        <div className="font-mono text-lg font-semibold tracking-widest text-slate-900 dark:text-white">
                          {previewResetCode}
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Mã xác nhận (6 chữ số)
                      </label>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        maxLength={6}
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Nhập 6 chữ số"
                        className="w-full px-3.5 py-2.5 font-mono text-sm tracking-widest rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        MK mới (tối thiểu 6 ký tự)
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Nhập mật khẩu mới"
                          autoComplete="new-password"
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
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Nhập lại MK mới
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Xác nhận mật khẩu mới"
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {loading ? 'Đang cập nhật...' : 'Xác nhận đặt lại mật khẩu'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  ← Quay lại đăng nhập
                </button>
              </>
            )}
          </form>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            TK Quản trị:{' '}
            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
              {adminTk}
            </span>
            {' · '}
            TK Khách:{' '}
            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
              {customerTk}
            </span>
          </p>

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
          Mật khẩu được băm scrypt trên máy chủ; có thể ghi đè bằng biến môi trường{' '}
          <span className="font-mono">ADMIN_PASSWORD</span> /{' '}
          <span className="font-mono">CUSTOMER_PASSWORD</span>.
        </p>
      </div>
    </div>
  );
}
