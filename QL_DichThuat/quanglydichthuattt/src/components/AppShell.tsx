import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCheck,
  Code2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe2,
  History,
  Inbox,
  KanbanSquare,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  User as UserIcon,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { InstallAppButton } from './InstallAppButton.tsx';
import { api } from '../services/api.ts';
import { formatRelativeDate, ROLE_LABELS, type NotificationItem, type User } from '../types/domain.ts';

export type NavRoute =
  | 'dashboard'
  | 'kanban'
  | 'calendar'
  | 'requests'
  | 'dossiers'
  | 'tickets'
  | 'customers'
  | 'quotes'
  | 'finance'
  | 'handovers'
  | 'translator'
  | 'languages'
  | 'analysis'
  | 'constraints'
  | 'versions'
  | 'collaborators'
  | 'users'
  | 'audit-logs'
  | 'settings'
  | 'api-docs'
  | 'profile';

export interface SidebarCounts {
  requests?: number;
  dossiers: number;
  languages: number;
  constraints: number;
  versions: number;
  violations: number;
}

interface NavItem {
  id: NavRoute;
  label: string;
  icon: typeof LayoutDashboard;
  countKey?: keyof SidebarCounts;
  adminOnly?: boolean;
}

const OPERATIONS_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'requests', label: 'Yêu cầu khách', icon: Inbox, countKey: 'requests' },
  { id: 'dossiers', label: 'Hồ sơ dịch', icon: FileText, countKey: 'dossiers' },
  { id: 'kanban', label: 'Bảng Kanban', icon: KanbanSquare },
  { id: 'calendar', label: 'Lịch công việc', icon: Calendar },
  { id: 'tickets', label: 'Khiếu nại & sửa', icon: LifeBuoy },
];

const BUSINESS_NAV: NavItem[] = [
  { id: 'customers', label: 'Khách hàng', icon: Briefcase },
  { id: 'quotes', label: 'Báo giá', icon: FileSpreadsheet },
  { id: 'finance', label: 'Thu chi & công nợ', icon: Wallet },
  { id: 'handovers', label: 'Bàn giao', icon: PackageCheck },
];

const WORKSPACE_NAV: NavItem[] = [
  { id: 'translator', label: 'Dịch nhanh', icon: Languages },
  { id: 'versions', label: 'Phiên bản dịch', icon: GitBranch, countKey: 'versions' },
  { id: 'constraints', label: 'Quy tắc hạn chế', icon: ShieldAlert, countKey: 'constraints' },
  { id: 'analysis', label: 'Phân tích văn bản', icon: Activity },
  { id: 'languages', label: 'Ngôn ngữ', icon: Globe2, countKey: 'languages' },
];

const SYSTEM_NAV: NavItem[] = [
  { id: 'collaborators', label: 'Cộng tác viên', icon: UserCheck },
  { id: 'users', label: 'Tài khoản', icon: Users, adminOnly: true },
  { id: 'audit-logs', label: 'Nhật ký hoạt động', icon: History },
  { id: 'settings', label: 'Cài đặt hệ thống', icon: Settings },
  { id: 'api-docs', label: 'Tài liệu & API', icon: Code2 },
  { id: 'profile', label: 'Hồ sơ cá nhân', icon: UserIcon },
];

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Tổng quan',
  kanban: 'Bảng công việc Kanban',
  calendar: 'Lịch công việc & hạn chót',
  requests: 'Yêu cầu khách hàng',
  dossiers: 'Hồ sơ dịch thuật',
  tickets: 'Khiếu nại & chỉnh sửa',
  customers: 'Quản lý khách hàng',
  quotes: 'Báo giá dịch thuật',
  finance: 'Thu chi & công nợ',
  handovers: 'Bàn giao hồ sơ',
  translator: 'Dịch thuật song song',
  versions: 'Phiên bản dịch',
  constraints: 'Quy tắc hạn chế',
  analysis: 'Phân tích văn bản',
  languages: 'Ngôn ngữ',
  collaborators: 'Cộng tác viên dịch thuật',
  users: 'Quản lý tài khoản',
  'audit-logs': 'Nhật ký hoạt động',
  settings: 'Cài đặt hệ thống',
  'api-docs': 'Tài liệu & API',
  profile: 'Hồ sơ cá nhân',
};

const ROUTE_GROUPS: Record<NavRoute, string> = {
  dashboard: 'Điều hành',
  kanban: 'Điều hành',
  calendar: 'Điều hành',
  requests: 'Điều hành',
  dossiers: 'Điều hành',
  tickets: 'Điều hành',
  customers: 'Kinh doanh',
  quotes: 'Kinh doanh',
  finance: 'Kinh doanh',
  handovers: 'Kinh doanh',
  translator: 'Biên dịch',
  versions: 'Biên dịch',
  constraints: 'Biên dịch',
  analysis: 'Biên dịch',
  languages: 'Biên dịch',
  collaborators: 'Hệ thống',
  users: 'Hệ thống',
  'audit-logs': 'Hệ thống',
  settings: 'Hệ thống',
  'api-docs': 'Hệ thống',
  profile: 'Hệ thống',
};

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  user: User;
  isDark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onCreateDossier: () => void;
  onGlobalSearch: (query: string) => void;
  onViewCustomerPortal: () => void;
  counts?: SidebarCounts;
  children: ReactNode;
}

export function AppShell({
  activeRoute,
  onNavigate,
  user,
  isDark,
  onToggleTheme,
  onLogout,
  onCreateDossier,
  onGlobalSearch,
  onViewCustomerPortal,
  counts,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dichhoso-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  async function refreshNotifications() {
    try {
      const data = await api.listNotifications();
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      // Non-blocking
    }
  }

  useEffect(() => {
    void refreshNotifications();
  }, [activeRoute]);

  useEffect(() => {
    try {
      localStorage.setItem('dichhoso-sidebar-collapsed', collapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setPaletteQuery('');
      } else if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        if (notifOpen) setNotifOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, notifOpen]);

  const visibleSystemNav = useMemo(
    () => SYSTEM_NAV.filter((item) => !item.adminOnly || user.role === 'admin'),
    [user.role],
  );

  const allNavItems = useMemo(
    () => [...OPERATIONS_NAV, ...BUSINESS_NAV, ...WORKSPACE_NAV, ...visibleSystemNav],
    [visibleSystemNav],
  );

  const filteredRoutes = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return allNavItems;
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        ROUTE_TITLES[item.id].toLowerCase().includes(q),
    );
  }, [allNavItems, paletteQuery]);

  function handleSelect(route: NavRoute) {
    onNavigate(route);
    setDrawerOpen(false);
    setPaletteOpen(false);
  }

  function handlePaletteSubmit(e: FormEvent) {
    e.preventDefault();
    const q = paletteQuery.trim();
    if (!q) return;
    if (filteredRoutes.length === 1) {
      handleSelect(filteredRoutes[0].id);
      return;
    }
    onGlobalSearch(q);
    setPaletteOpen(false);
    setPaletteQuery('');
  }

  function renderNavList(items: NavItem[], isCompact: boolean) {
    return (
      <div className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          const countVal = item.countKey && counts ? counts[item.countKey] : undefined;
          const showViolationHighlight =
            item.id === 'constraints' && counts && counts.violations > 0;
          const showPendingRequestHighlight =
            item.id === 'requests' && typeof countVal === 'number' && countVal > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              title={isCompact ? item.label : undefined}
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-2' : 'justify-between px-3'
              } py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1E3A5F] text-white font-semibold dark:bg-[#2B5B84]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70 font-medium'
              }`}
            >
              <span className={`flex items-center ${isCompact ? '' : 'gap-2.5'} min-w-0`}>
                <Icon className="w-4 h-4 shrink-0" />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </span>
              {!isCompact && typeof countVal === 'number' && (
                <span
                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                    active
                      ? 'text-white/85'
                      : showViolationHighlight
                        ? 'text-red-700 dark:text-red-400 font-semibold'
                        : showPendingRequestHighlight
                          ? 'text-amber-700 dark:text-amber-400 font-semibold'
                          : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {countVal}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  function renderSidebar(isCompact: boolean) {
    return (
      <div className="h-full flex flex-col bg-white dark:bg-[#131A24] border-r border-slate-200 dark:border-slate-800">
        <div
          className={`h-14 flex items-center ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          } border-b border-slate-200 dark:border-slate-800 shrink-0`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap min-w-0"
            title="DịchHồSơ"
          >
            <div className="w-7 h-7 rounded-lg bg-[#1E3A5F] dark:bg-[#2B5B84] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5" />
            </div>
            {!isCompact && (
              <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                DịchHồSơ
              </span>
            )}
          </button>
          {!isCompact && (
            <>
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Thu gọn thanh bên"
                title="Thu gọn thanh bên"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Đóng menu"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <nav className="flex-1 px-2.5 py-3 overflow-y-auto space-y-4">
          {isCompact && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="w-full flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Mở rộng thanh bên"
              title="Mở rộng thanh bên"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <div>
            {!isCompact && (
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Điều hành
              </p>
            )}
            {renderNavList(OPERATIONS_NAV, isCompact)}
          </div>
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
            {!isCompact && (
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Kinh doanh
              </p>
            )}
            {renderNavList(BUSINESS_NAV, isCompact)}
          </div>
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
            {!isCompact && (
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Biên dịch
              </p>
            )}
            {renderNavList(WORKSPACE_NAV, isCompact)}
          </div>
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
            {!isCompact && (
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Hệ thống
              </p>
            )}
            {renderNavList(visibleSystemNav, isCompact)}
          </div>
        </nav>

        <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-1.5">
          {!isCompact && (
            <InstallAppButton variant="sidebar" onBeforeOpen={() => setDrawerOpen(false)} />
          )}
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onViewCustomerPortal();
            }}
            title={isCompact ? 'Xem trang khách hàng' : undefined}
            className={`w-full flex items-center ${
              isCompact ? 'justify-center px-2' : 'justify-between px-3'
            } py-2 text-xs font-medium text-[#1E3A5F] dark:text-[#9AC6ED] bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 rounded-lg transition-colors cursor-pointer`}
          >
            {!isCompact && <span>Trang khách hàng</span>}
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </button>
          <div
            className={`flex items-center ${
              isCompact ? 'justify-center' : 'gap-2.5 px-2'
            } py-1.5`}
          >
            <img
              src={user.avatarUrl || '/src/assets/images/translator_avatar_1797812938316.jpg'}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-200 dark:bg-slate-800"
            />
            {!isCompact && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {user.fullName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.isDemo ? 'Phiên dùng thử' : ROLE_LABELS[user.role] || user.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100">
      {/* Desktop sidebar (collapsible) */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[240px]'
        }`}
      >
        {renderSidebar(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-[260px] max-w-[84vw] h-full z-10">
            {renderSidebar(false)}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/95 dark:bg-[#131A24]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
                {ROUTE_GROUPS[activeRoute]}
              </span>
              <span
                className="hidden sm:inline text-slate-300 dark:text-slate-700"
                aria-hidden="true"
              >
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {ROUTE_TITLES[activeRoute]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPaletteQuery('');
                setPaletteOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Tìm nhanh hồ sơ hoặc trang...</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-slate-400 dark:text-slate-500 pl-2">
                Ctrl+K
              </kbd>
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) void refreshNotifications();
                }}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Trung tâm thông báo"
                title="Thông báo"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 z-50 rounded-xl bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Thông báo ({unreadCount} chưa đọc)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.markAllNotificationsRead();
                            void refreshNotifications();
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Đọc tất cả
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                      {notifications.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-500">Chưa có thông báo mới.</p>
                      ) : (
                        notifications.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={async () => {
                              if (!item.isRead && !item.id.startsWith('live-')) {
                                await api.markNotificationRead(item.id);
                              }
                              setNotifOpen(false);
                              const target = allNavItems.find((n) => n.id === item.linkRoute);
                              if (target) onNavigate(target.id);
                              void refreshNotifications();
                            }}
                            className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                              item.isRead ? 'opacity-70' : 'bg-slate-50/60 dark:bg-slate-800/20'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {item.title}
                              </span>
                              <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0 font-mono">
                                {formatRelativeDate(item.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {item.message}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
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
            <button
              type="button"
              onClick={onCreateDossier}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Tạo hồ sơ</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
          {children}
        </main>
      </div>

      {/* Ctrl+K Quick Command Palette */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-slate-950/45 backdrop-blur-[1px]"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <form
              onSubmit={handlePaletteSubmit}
              className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800"
            >
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Gõ tên trang hoặc từ khóa hồ sơ để tìm nhanh..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {paletteQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    onGlobalSearch(paletteQuery.trim());
                    setPaletteOpen(false);
                    setPaletteQuery('');
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left rounded-lg text-[#1E3A5F] dark:text-[#8DC0EE] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="truncate">
                    Tìm hồ sơ chứa “<strong>{paletteQuery.trim()}</strong>”
                  </span>
                  <span className="text-xs text-slate-400 shrink-0">Enter</span>
                </button>
              )}
              {filteredRoutes.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
                      {ROUTE_GROUPS[item.id]}
                    </span>
                  </button>
                );
              })}
              {filteredRoutes.length === 0 && !paletteQuery.trim() && (
                <p className="py-6 text-center text-xs text-slate-500">Không tìm thấy mục nào.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
