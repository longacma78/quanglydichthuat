import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  BookOpen,
  Code2,
  ExternalLink,
  FileText,
  GitBranch,
  Globe2,
  Inbox,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  ShieldAlert,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { InstallAppButton } from './InstallAppButton.tsx';
import { ROLE_LABELS, type User } from '../types/domain.ts';

export type NavRoute =
  | 'dashboard'
  | 'translator'
  | 'requests'
  | 'dossiers'
  | 'languages'
  | 'analysis'
  | 'constraints'
  | 'versions'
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
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'translator', label: 'Dịch nhanh', icon: Languages },
  { id: 'requests', label: 'Yêu cầu khách', icon: Inbox, countKey: 'requests' },
  { id: 'dossiers', label: 'Hồ sơ cần dịch', icon: FileText, countKey: 'dossiers' },
  { id: 'languages', label: 'Ngôn ngữ', icon: Globe2, countKey: 'languages' },
  { id: 'analysis', label: 'Phân tích', icon: Activity },
  { id: 'constraints', label: 'Hạn chế', icon: ShieldAlert, countKey: 'constraints' },
  { id: 'versions', label: 'Phiên bản dịch', icon: GitBranch, countKey: 'versions' },
];

const SECONDARY_NAV: NavItem[] = [
  { id: 'api-docs', label: 'Tài liệu & API', icon: Code2 },
  { id: 'profile', label: 'Hồ sơ cá nhân', icon: UserIcon },
];

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Tổng quan',
  translator: 'Dịch thuật song song',
  requests: 'Yêu cầu khách hàng',
  dossiers: 'Hồ sơ cần dịch',
  languages: 'Ngôn ngữ',
  analysis: 'Phân tích văn bản',
  constraints: 'Quy tắc hạn chế',
  versions: 'Phiên bản dịch',
  'api-docs': 'Tài liệu & API',
  profile: 'Hồ sơ cá nhân',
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
  const [headerQuery, setHeaderQuery] = useState('');

  function handleSelect(route: NavRoute) {
    onNavigate(route);
    setDrawerOpen(false);
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    onGlobalSearch(headerQuery.trim());
    setDrawerOpen(false);
  }

  function renderNavList(items: NavItem[]) {
    return (
      <div className="space-y-1">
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
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] font-semibold dark:bg-[#2B5B84]/25 dark:text-[#9AC6ED]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70 font-medium'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof countVal === 'number' && (
                <span
                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                    showViolationHighlight
                      ? 'text-red-700 dark:text-red-400 font-semibold'
                      : showPendingRequestHighlight
                        ? 'text-amber-700 dark:text-amber-400 font-semibold'
                        : active
                          ? 'text-[#1E3A5F]/80 dark:text-[#9AC6ED]/80'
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

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-[#131A24] border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#1E3A5F] to-[#2B5B84] text-white flex items-center justify-center shrink-0 shadow-sm">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            DịchHồSơ
          </span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Đóng menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 overflow-y-auto flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <p className="px-3 mb-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Không gian biên dịch
            </p>
            {renderNavList(PRIMARY_NAV)}
          </div>
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <p className="px-3 mb-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            Hệ thống & tài khoản
          </p>
          {renderNavList(SECONDARY_NAV)}
        </div>
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        <InstallAppButton variant="sidebar" onBeforeOpen={() => setDrawerOpen(false)} />
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            onViewCustomerPortal();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-[#1E3A5F] dark:text-[#9AC6ED] bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 rounded-lg transition-colors cursor-pointer"
        >
          <span>Xem trang khách hàng</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </button>
        <div className="flex items-center gap-3 px-2 py-1.5 rounded-lg">
          <img
            src={user.avatarUrl || '/src/assets/images/translator_avatar_1797812938316.jpg'}
            alt={user.fullName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-200 dark:bg-slate-800"
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.fullName}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user.isDemo ? 'Phiên dùng thử' : ROLE_LABELS[user.role] || user.title}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[84vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/95 dark:bg-[#131A24]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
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
              <span
                onClick={() => handleSelect('dashboard')}
                className="hidden sm:inline font-display font-semibold text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap transition-colors"
              >
                DịchHồSơ
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {ROUTE_TITLES[activeRoute]}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex relative flex-1 max-w-sm mx-4"
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder="Tìm nhanh hồ sơ, mã HS, từ khóa..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:bg-white dark:focus:bg-[#131A24] focus:outline-none transition-colors"
            />
          </form>

          <div className="flex items-center gap-2.5 shrink-0">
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo hồ sơ</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
