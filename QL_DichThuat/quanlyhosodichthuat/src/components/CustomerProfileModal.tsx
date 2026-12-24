import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import { USER_ENVIRONMENT_LABELS, type User, type UserEnvironment } from '../types/domain.ts';
import { Modal } from './Modal.tsx';

interface CustomerProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  onUpdated: (user: User, message: string) => void;
}

const ENV_OPTIONS = Object.entries(USER_ENVIRONMENT_LABELS) as Array<[UserEnvironment, string]>;

export function CustomerProfileModal({
  open,
  onClose,
  user,
  onUpdated,
}: CustomerProfileModalProps) {
  const [tab, setTab] = useState<'info' | 'password'>('info');
  const [lastName, setLastName] = useState(user.lastName || '');
  const [firstName, setFirstName] = useState(user.firstName || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [environment, setEnvironment] = useState<UserEnvironment>(user.environment || 'personal');
  const [organization, setOrganization] = useState(user.organization || '');
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoError, setInfoError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  useEffect(() => {
    if (open) {
      const parts = (user.fullName || '').trim().split(/\s+/);
      const fallbackFirst = parts.length > 0 ? parts[parts.length - 1] : '';
      const fallbackLast = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
      setLastName(user.lastName ?? fallbackLast);
      setFirstName(user.firstName ?? fallbackFirst);
      setPhone(user.phone || '');
      setEnvironment(user.environment || 'personal');
      setOrganization(user.organization || '');
      setInfoError('');
      setPwdError('');
      setPwdSuccess('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTab('info');
    }
  }, [open, user]);

  async function handleSaveInfo(e: FormEvent) {
    e.preventDefault();
    setInfoError('');
    const fullName = `${lastName.trim()} ${firstName.trim()}`.trim();
    if (fullName.length < 2) {
      setInfoError('Họ và tên phải có ít nhất 2 ký tự.');
      return;
    }
    setSavingInfo(true);
    try {
      const res = await api.updateProfile({
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        fullName,
        phone: phone.trim(),
        environment,
        organization: organization.trim(),
      });
      onUpdated(res.data, 'Đã cập nhật thông tin tài khoản.');
      onClose();
    } catch (err) {
      setInfoError(err instanceof ApiError ? err.message : 'Không thể cập nhật thông tin.');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleSavePassword(e: FormEvent) {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');
    if (newPassword.length < 6) {
      setPwdError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('Xác nhận mật khẩu mới không khớp.');
      return;
    }
    setSavingPwd(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdSuccess('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setPwdError(err instanceof ApiError ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setSavingPwd(false);
    }
  }

  const accountSubtitle = user.username ? `TK: ${user.username} · ${user.email}` : user.email;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tài khoản khách hàng"
      description={accountSubtitle}
      size="md"
    >
      <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 mb-5">
        <button
          type="button"
          onClick={() => {
            setTab('info');
            setInfoError('');
          }}
          className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
            tab === 'info'
              ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Thông tin liên hệ
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('password');
            setPwdError('');
            setPwdSuccess('');
          }}
          className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
            tab === 'password'
              ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Đổi mật khẩu
        </button>
      </div>

      {tab === 'info' ? (
        <form onSubmit={handleSaveInfo} className="space-y-4">
          {infoError && (
            <div
              role="alert"
              className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
            >
              {infoError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Họ
              </label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tên
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Số điện thoại
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="VD: 0912345678"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Môi trường sử dụng
            </label>
            <select
              value={environment}
              onChange={(e) => setEnvironment(e.target.value as UserEnvironment)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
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
              Đơn vị / Trường học / Công ty
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="VD: Trường ĐH ABC / Công ty TNHH Sao Việt"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingInfo}
              className="px-5 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {savingInfo ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSavePassword} className="space-y-4">
          {pwdError && (
            <div
              role="alert"
              className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
            >
              {pwdError}
            </div>
          )}
          {pwdSuccess && (
            <div
              role="status"
              className="px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg"
            >
              {pwdSuccess}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              MK hiện tại
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              MK mới (tối thiểu 6 ký tự)
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Xác nhận MK mới
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingPwd}
              className="px-5 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {savingPwd ? 'Đang đổi...' : 'Đổi mật khẩu'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
