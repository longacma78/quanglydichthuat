import { useCallback, useEffect, useState } from 'react';
import { Search, Trash2, Users } from 'lucide-react';
import { ConfirmDialog } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  formatShortDate,
  ROLE_LABELS,
  USER_ENVIRONMENT_LABELS,
  type AdminUserItem,
  type AdminUsersResponse,
  type User,
  type UserEnvironment,
} from '../types/domain.ts';

interface UsersViewProps {
  currentUser: User;
  refreshKey: number;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const ROLE_FILTERS: Array<{ value: '' | User['role']; label: string }> = [
  { value: '', label: 'Tất cả' },
  { value: 'customer', label: 'Khách hàng' },
  { value: 'translator', label: 'Biên dịch' },
  { value: 'reviewer', label: 'Biên tập' },
  { value: 'admin', label: 'Quản trị' },
];

const ENV_OPTIONS = Object.entries(USER_ENVIRONMENT_LABELS) as Array<[UserEnvironment, string]>;

export function UsersView({ currentUser, refreshKey, notify }: UsersViewProps) {
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [roleFilter, setRoleFilter] = useState<'' | User['role']>('');
  const [envFilter, setEnvFilter] = useState('');
  const [search, setSearch] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listAdminUsers({
        role: roleFilter || undefined,
        environment: envFilter || undefined,
        search: search.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, envFilter, search]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers, refreshKey]);

  async function handleChangeRole(target: AdminUserItem, nextRole: User['role']) {
    if (target.role === nextRole) return;
    setUpdatingRoleId(target.id);
    try {
      await api.updateAdminUserRole(target.id, nextRole);
      notify(`Đã chuyển vai trò ${target.username || target.email} sang ${ROLE_LABELS[nextRole]}.`);
      await loadUsers();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật vai trò.', 'error');
    } finally {
      setUpdatingRoleId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.deleteAdminUser(deleteTarget.id);
      notify(res.message || 'Đã xóa tài khoản.');
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa tài khoản.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleConfirmCleanup() {
    setCleaning(true);
    try {
      const res = await api.cleanupDemoUsers();
      notify(res.message || 'Đã dọn sạch tài khoản dùng thử.');
      setCleanupOpen(false);
      await loadUsers();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể dọn tài khoản dùng thử.', 'error');
    } finally {
      setCleaning(false);
    }
  }

  const summary = data?.summary ?? {
    total: 0,
    customers: 0,
    translators: 0,
    reviewers: 0,
    admins: 0,
    demos: 0,
  };
  const items = data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Quản lý tài khoản
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Theo dõi khách hàng, biên dịch viên, môi trường sử dụng và phân quyền hệ thống
          </p>
        </div>
        {summary.demos > 0 && (
          <button
            type="button"
            onClick={() => setCleanupOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-red-700 dark:text-red-400 bg-white dark:bg-[#131A24] border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Dọn {summary.demos} tài khoản dùng thử</span>
          </button>
        )}
      </div>

      {/* Unified summary bar */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tổng tài khoản
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.total}
          </div>
        </div>
        <div className="p-4 border-l lg:border-l-0 border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Khách hàng</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#1E3A5F] dark:text-[#8DC0EE]">
            {summary.customers}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Biên dịch & Biên tập
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.translators + summary.reviewers}
          </div>
        </div>
        <div className="p-4 border-l lg:border-l-0 border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Quản trị / Dùng thử
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.admins}{' '}
            <span className="text-sm font-normal text-slate-400">/ {summary.demos}</span>
          </div>
        </div>
      </section>

      {/* Filters & table */}
      <section className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto">
            {ROLE_FILTERS.map((f) => (
              <button
                key={f.value || 'all'}
                type="button"
                onClick={() => setRoleFilter(f.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  roleFilter === f.value
                    ? 'bg-[#1E3A5F] text-white dark:bg-[#2B5B84]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm TK, họ tên, SĐT, email..."
                className="w-full pl-8 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <select
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              <option value="">Mọi môi trường</option>
              {ENV_OPTIONS.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="m-4 px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0C1118]/50">
                <th className="py-2.5 px-4">Tài khoản</th>
                <th className="py-2.5 px-4">Liên hệ</th>
                <th className="py-2.5 px-4">Môi trường / Đơn vị</th>
                <th className="py-2.5 px-4">Vai trò</th>
                <th className="py-2.5 px-4 text-right">Hoạt động</th>
                <th className="py-2.5 px-4 text-right">Ngày tạo</th>
                <th className="py-2.5 px-4 text-right">Tác vụ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                [1, 2, 3, 4].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={7} className="py-4 px-4">
                      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-slate-500">
                    <Users className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                    <p className="text-sm">Không tìm thấy tài khoản nào khớp bộ lọc.</p>
                  </td>
                </tr>
              ) : (
                items.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const canDelete = !isSelf && u.role !== 'admin';
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {u.fullName}
                          {isSelf && (
                            <span className="ml-2 text-xs font-normal text-[#1E3A5F] dark:text-[#8DC0EE]">
                              (bạn)
                            </span>
                          )}
                          {u.isDemo && (
                            <span className="ml-2 text-xs font-normal text-amber-700 dark:text-amber-400">
                              · dùng thử
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {u.username || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs text-slate-800 dark:text-slate-200">{u.email}</div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {u.phone || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {u.environment ? USER_ENVIRONMENT_LABELS[u.environment] : '—'}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                          {u.organization || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.role}
                          disabled={isSelf || updatingRoleId === u.id}
                          onChange={(e) => void handleChangeRole(u, e.target.value as User['role'])}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:border-[#1E3A5F] focus:outline-none cursor-pointer"
                        >
                          <option value="customer">Khách hàng</option>
                          <option value="translator">Biên dịch viên</option>
                          <option value="reviewer">Biên tập viên</option>
                          <option value="admin">Quản trị viên</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {u.dossierCount} HS · {u.requestCount} YC
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(u.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={!canDelete}
                          onClick={() => setDeleteTarget(u)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          title={
                            isSelf
                              ? 'Không thể tự xóa'
                              : u.role === 'admin'
                                ? 'Không thể xóa tài khoản quản trị'
                                : 'Xóa tài khoản'
                          }
                          aria-label="Xóa tài khoản"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Xóa tài khoản"
        message={`Bạn có chắc muốn xóa tài khoản "${deleteTarget?.username || deleteTarget?.email || ''}"?`}
        loading={deleting}
      />

      <ConfirmDialog
        open={cleanupOpen}
        onClose={() => setCleanupOpen(false)}
        onConfirm={handleConfirmCleanup}
        title="Dọn sạch tài khoản dùng thử"
        message={`Hệ thống sẽ xóa toàn bộ ${summary.demos} tài khoản dùng thử cùng các hồ sơ, ngôn ngữ, quy tắc và phiên bản dịch tạm của chúng. Tài khoản chính sẽ không bị ảnh hưởng.`}
        loading={cleaning}
      />
    </div>
  );
}
