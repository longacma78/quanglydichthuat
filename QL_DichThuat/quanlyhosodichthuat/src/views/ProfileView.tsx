import { useEffect, useState, type FormEvent } from 'react';
import { LogOut } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import type { User } from '../types/domain.ts';

interface ProfileViewProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function ProfileView({ user, onUserUpdated, onLogout, notify }: ProfileViewProps) {
  const [profile, setProfile] = useState<User>(user);
  const [fullName, setFullName] = useState(user.fullName);
  const [title, setTitle] = useState(user.title);
  const [organization, setOrganization] = useState(user.organization);
  const [bio, setBio] = useState(user.bio);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setProfile(res);
        setFullName(res.fullName);
        setTitle(res.title);
        setOrganization(res.organization);
        setBio(res.bio);
      })
      .catch(() => {});
  }, []);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({ fullName, title, organization, bio });
      setProfile((prev) => ({ ...prev, ...res.data }));
      onUserUpdated(res.data);
      notify(res.message || 'Đã cập nhật hồ sơ cá nhân.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật hồ sơ.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setProfile((prev) => ({ ...prev, isDemo: false }));
      notify(res.message || 'Đã đổi mật khẩu thành công.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể đổi mật khẩu.', 'error');
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Hồ sơ cá nhân & bảo mật
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Quản lý thông tin biên dịch viên, thống kê tài khoản và bảo mật mật khẩu đăng nhập.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Đăng xuất</span>
        </button>
      </div>

      {/* Identity card */}
      <div className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={profile.avatarUrl || '/src/assets/images/translator_avatar_1797812938316.jpg'}
            alt={profile.fullName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-200 dark:bg-slate-800"
          />
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {profile.fullName}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">{profile.email}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {profile.title} · {profile.organization}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-6 text-center sm:text-right border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100 dark:border-slate-800">
          <div>
            <div className="font-mono tabular-nums text-lg font-semibold">
              {profile.stats?.dossierCount ?? 0}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Hồ sơ</div>
          </div>
          <div>
            <div className="font-mono tabular-nums text-lg font-semibold">
              {profile.stats?.versionCount ?? 0}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Phiên bản</div>
          </div>
          <div>
            <div className="font-mono tabular-nums text-lg font-semibold">
              {profile.stats?.languageCount ?? 0}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Ngôn ngữ</div>
          </div>
        </div>
      </div>

      {/* Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Thông tin biên dịch viên
          </h3>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Họ và tên
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Chức danh
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Đơn vị công tác
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Giới thiệu ngắn
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {savingProfile ? 'Đang lưu...' : 'Lưu thông tin'}
          </button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl space-y-4 self-start"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Cập nhật mật khẩu
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Mật khẩu được băm bằng thuật toán scrypt kèm salt ngẫu nhiên trên máy chủ.
          </p>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {profile.isDemo ? 'Xác nhận phiên dùng thử (nhập bất kỳ)' : 'Mật khẩu hiện tại'}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mật khẩu mới
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="Tối thiểu 6 ký tự"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {savingPassword ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
}
