import { useCallback, useEffect, useState } from 'react';
import { AppShell, type NavRoute, type SidebarCounts } from './components/AppShell.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DossierDetailDrawer } from './components/DossierDetailDrawer.tsx';
import { DossierFormModal } from './components/DossierFormModal.tsx';
import { ConfirmDialog } from './components/Modal.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { api, ApiError, setAuthToken, setUnauthorizedHandler } from './services/api.ts';
import type { Dossier, Language, User } from './types/domain.ts';
import { AnalysisView } from './views/AnalysisView.tsx';
import { ApiDocsView } from './views/ApiDocsView.tsx';
import { AuditLogsView } from './views/AuditLogsView.tsx';
import { CalendarView } from './views/CalendarView.tsx';
import { ClientRequestsView } from './views/ClientRequestsView.tsx';
import { CollaboratorsView } from './views/CollaboratorsView.tsx';
import { ConstraintsView } from './views/ConstraintsView.tsx';
import { CustomerPortalView } from './views/CustomerPortalView.tsx';
import { CustomersView } from './views/CustomersView.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { DossiersView } from './views/DossiersView.tsx';
import { FinanceView } from './views/FinanceView.tsx';
import { HandoversView } from './views/HandoversView.tsx';
import { KanbanView } from './views/KanbanView.tsx';
import { LanguagesView } from './views/LanguagesView.tsx';
import { ProfileView } from './views/ProfileView.tsx';
import { QuotesView } from './views/QuotesView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { TicketsView } from './views/TicketsView.tsx';
import { TranslatorView } from './views/TranslatorView.tsx';
import { UsersView } from './views/UsersView.tsx';
import { VersionsView } from './views/VersionsView.tsx';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dichhoso-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [portal, setPortal] = useState<'customer' | 'manager'>('customer');
  const [user, setUser] = useState<User | null>(null);
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [languages, setLanguages] = useState<Language[]>([]);
  const [sidebarCounts, setSidebarCounts] = useState<SidebarCounts | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);

  // Cross-view filters from header search / dashboard CTA
  const [pendingSearch, setPendingSearch] = useState('');
  const [pendingPriority, setPendingPriority] = useState('');

  // Overlays
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingDossier, setEditingDossier] = useState<Dossier | null>(null);
  const [deletingDossier, setDeletingDossier] = useState<Dossier | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('dichhoso-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  const handleForceSignOut = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setSelectedDossierId(null);
    setLanguages([]);
    setSidebarCounts(undefined);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleForceSignOut);
    return () => setUnauthorizedHandler(null);
  }, [handleForceSignOut]);

  const loadWorkspaceMeta = useCallback(async () => {
    if (!user || user.role === 'customer') return;
    try {
      const [langList, dash] = await Promise.all([
        api.listLanguages(),
        api.getDashboard(),
      ]);
      setLanguages(langList);
      setSidebarCounts({
        requests: dash.summary.pendingRequestsCount ?? 0,
        dossiers: dash.summary.totalDossiers,
        languages: dash.summary.totalLanguages,
        constraints: dash.summary.totalConstraints,
        versions: dash.summary.totalVersions,
        violations: dash.summary.activeViolationCount,
      });
    } catch {
      // Handled per view
    }
  }, [user]);

  useEffect(() => {
    loadWorkspaceMeta();
  }, [loadWorkspaceMeta, refreshKey]);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setSelectedDossierId(null);
    setLanguages([]);
    setSidebarCounts(undefined);
    setActiveRoute('dashboard');
  }

  function openCreateDossier() {
    setEditingDossier(null);
    setFormModalOpen(true);
  }

  function openEditDossier(dossier: Dossier) {
    setEditingDossier(dossier);
    setFormModalOpen(true);
  }

  async function handleConfirmDeleteDossier() {
    if (!deletingDossier) return;
    setDeleteLoading(true);
    try {
      await api.deleteDossier(deletingDossier.id);
      if (selectedDossierId === deletingDossier.id) {
        setSelectedDossierId(null);
      }
      setDeletingDossier(null);
      triggerRefresh();
      notify('Đã xóa hồ sơ dịch thuật.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa hồ sơ.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  }

  if (portal === 'customer') {
    return (
      <>
        <CustomerPortalView
          user={user}
          onAuthenticated={(authenticatedUser, message) => {
            setUser(authenticatedUser);
            if (message) notify(message);
            if (authenticatedUser.role !== 'customer') {
              triggerRefresh();
            }
          }}
          onUserUpdated={(updatedUser, message) => {
            setUser(updatedUser);
            if (message) notify(message);
          }}
          notify={notify}
          onLogout={() => void handleLogout()}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onEnterManager={() => setPortal('manager')}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-5 right-5 z-[60] max-w-sm px-4 py-3 text-sm font-medium rounded-lg shadow-lg border transition-opacity ${
              toast.tone === 'error'
                ? 'bg-red-700 text-white border-red-800'
                : 'bg-slate-900 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-200'
            }`}
          >
            {toast.message}
          </div>
        )}
        <OfflineIndicator />
      </>
    );
  }

  if (!user || user.role === 'customer') {
    return (
      <AuthScreen
        onAuthenticated={(authenticatedUser, message) => {
          setUser(authenticatedUser);
          if (message) notify(message);
          if (authenticatedUser.role === 'customer') {
            setPortal('customer');
            notify('Đã đăng nhập bằng tài khoản khách hàng.');
            return;
          }
          setActiveRoute('dashboard');
          triggerRefresh();
        }}
        onBackToCustomer={() => setPortal('customer')}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
      />
    );
  }

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        user={user}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onLogout={handleLogout}
        onCreateDossier={openCreateDossier}
        onGlobalSearch={(query) => {
          setPendingSearch(query);
          setPendingPriority('');
          setActiveRoute('dossiers');
        }}
        onViewCustomerPortal={() => setPortal('customer')}
        counts={sidebarCounts}
      >
        {activeRoute === 'dashboard' && (
          <DashboardView
            refreshKey={refreshKey}
            userName={user.fullName}
            userRole={user.role}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            onNavigate={setActiveRoute}
            onCreateDossier={openCreateDossier}
            onOpenUrgentDossiers={() => {
              setPendingPriority('urgent');
              setPendingSearch('');
              setActiveRoute('dossiers');
            }}
            notify={notify}
          />
        )}
        {activeRoute === 'translator' && (
          <TranslatorView
            mode="manager"
            onOpenDossier={(id) => {
              triggerRefresh();
              setSelectedDossierId(id);
            }}
            notify={notify}
          />
        )}
        {activeRoute === 'requests' && (
          <ClientRequestsView
            refreshKey={refreshKey}
            onChanged={triggerRefresh}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            notify={notify}
          />
        )}
        {activeRoute === 'dossiers' && (
          <DossiersView
            languages={languages}
            refreshKey={refreshKey}
            initialSearch={pendingSearch}
            initialPriority={pendingPriority}
            onConsumeFilters={() => {
              setPendingSearch('');
              setPendingPriority('');
            }}
            onCreate={openCreateDossier}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            onEditDossier={openEditDossier}
            onDeleteDossier={(d) => setDeletingDossier(d)}
            onChanged={triggerRefresh}
            notify={notify}
          />
        )}
        {activeRoute === 'languages' && (
          <LanguagesView
            languages={languages}
            onChanged={triggerRefresh}
            notify={notify}
          />
        )}
        {activeRoute === 'analysis' && (
          <AnalysisView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            notify={notify}
          />
        )}
        {activeRoute === 'constraints' && (
          <ConstraintsView
            refreshKey={refreshKey}
            onChanged={triggerRefresh}
            notify={notify}
          />
        )}
        {activeRoute === 'versions' && (
          <VersionsView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            onChanged={triggerRefresh}
            notify={notify}
          />
        )}
        {activeRoute === 'kanban' && (
          <KanbanView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            onCreateDossier={openCreateDossier}
            onChanged={triggerRefresh}
            notify={notify}
          />
        )}
        {activeRoute === 'calendar' && (
          <CalendarView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            notify={notify}
          />
        )}
        {activeRoute === 'tickets' && (
          <TicketsView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            notify={notify}
          />
        )}
        {activeRoute === 'customers' && (
          <CustomersView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            notify={notify}
          />
        )}
        {activeRoute === 'quotes' && (
          <QuotesView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            onChanged={triggerRefresh}
            notify={notify}
          />
        )}
        {activeRoute === 'finance' && (
          <FinanceView refreshKey={refreshKey} notify={notify} />
        )}
        {activeRoute === 'handovers' && (
          <HandoversView
            refreshKey={refreshKey}
            onOpenDossier={(id) => setSelectedDossierId(id)}
            notify={notify}
          />
        )}
        {activeRoute === 'collaborators' && (
          <CollaboratorsView refreshKey={refreshKey} notify={notify} />
        )}
        {activeRoute === 'users' && user.role === 'admin' && (
          <UsersView currentUser={user} refreshKey={refreshKey} notify={notify} />
        )}
        {activeRoute === 'audit-logs' && (
          <AuditLogsView refreshKey={refreshKey} notify={notify} />
        )}
        {activeRoute === 'settings' && (
          <SettingsView user={user} notify={notify} />
        )}
        {activeRoute === 'api-docs' && <ApiDocsView notify={notify} />}
        {activeRoute === 'profile' && (
          <ProfileView
            user={user}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            notify={notify}
          />
        )}
      </AppShell>

      <DossierDetailDrawer
        dossierId={selectedDossierId}
        onClose={() => setSelectedDossierId(null)}
        onEdit={openEditDossier}
        onDelete={(d) => setDeletingDossier(d)}
        onChanged={triggerRefresh}
        notify={notify}
      />

      <DossierFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        languages={languages}
        initialDossier={editingDossier}
        onSaved={(saved, message) => {
          triggerRefresh();
          setSelectedDossierId(saved.id);
          notify(message);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingDossier)}
        onClose={() => setDeletingDossier(null)}
        onConfirm={handleConfirmDeleteDossier}
        title="Xóa hồ sơ dịch thuật"
        message={`Bạn có chắc muốn xóa hồ sơ "${deletingDossier?.title ?? ''}"? Toàn bộ phiên bản dịch, hạn chế riêng và lịch sử phân tích thuộc hồ sơ này cũng sẽ bị xóa.`}
        loading={deleteLoading}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm px-4 py-3 text-sm font-medium rounded-lg shadow-lg border transition-opacity ${
            toast.tone === 'error'
              ? 'bg-red-700 text-white border-red-800'
              : 'bg-slate-900 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-200'
          }`}
        >
          {toast.message}
        </div>
      )}
      <OfflineIndicator />
    </>
  );
}
