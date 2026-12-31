import type {
  AdminUsersResponse,
  AnalysisRecord,
  AnalysisSummaryItem,
  ApiContractData,
  AuditLogItem,
  CalendarEventItem,
  ClientRequest,
  CollaboratorItem,
  CompanySettingsData,
  Constraint,
  ConstraintViolation,
  CustomerDetailData,
  CustomerItem,
  DashboardData,
  Dossier,
  FinanceResponse,
  FinanceTransactionItem,
  HandoverItem,
  HandoverStatus,
  Language,
  NotificationItem,
  PublicCatalogData,
  QuoteItem,
  SetupStatus,
  SupportTicketItem,
  TranslationResult,
  TranslationTone,
  TranslationVersion,
  User,
  UserEnvironment,
  VersionDiffResponse,
} from '../types/domain.ts';

// Strictly held in JS memory — never persisted to localStorage or sessionStorage.
let memoryToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface Envelope<T> {
  success: boolean;
  message?: string;
  code?: string;
  data: T;
  total?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  skipAuthRedirect = false,
): Promise<Envelope<T>> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  let res: Response;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối máy chủ API. Vui lòng kiểm tra mạng.');
  }

  const text = await res.text();
  let json: Envelope<T> | null = null;
  try {
    json = text ? (JSON.parse(text) as Envelope<T>) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    if (res.status === 401 && !skipAuthRedirect && onUnauthorizedHandler) {
      onUnauthorizedHandler();
    }
    throw new ApiError(
      res.status,
      json?.code || 'REQUEST_FAILED',
      json?.message || `Yêu cầu thất bại (HTTP ${res.status}).`,
    );
  }

  return (json ?? { success: true, data: null as T }) as Envelope<T>;
}

export const api = {
  // Auth
  async register(payload: {
    username: string;
    password: string;
    lastName: string;
    firstName: string;
    phone: string;
    email: string;
    environment: UserEnvironment;
    title?: string;
    organization?: string;
    seedSampleData?: boolean;
  }) {
    const res = await request<{ token: string; user: User }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
    setAuthToken(res.data.token);
    return res.data;
  },

  async login(payload: { identifier: string; password: string }) {
    const res = await request<{ token: string; user: User }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
    setAuthToken(res.data.token);
    return res.data;
  },

  async forgotPassword(payload: { identifier: string; email: string; phone?: string }) {
    return request<{
      expiresInMinutes: number;
      deliveryMode: 'preview';
      previewCode: string;
      accountHint: string;
    }>(
      '/api/auth/forgot-password',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
  },

  async resetPassword(payload: {
    identifier: string;
    email: string;
    resetCode: string;
    newPassword: string;
  }) {
    return request<null>(
      '/api/auth/reset-password',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
  },

  async startDemoSession() {
    const res = await request<{ token: string; user: User }>(
      '/api/auth/demo',
      { method: 'POST' },
      true,
    );
    setAuthToken(res.data.token);
    return res.data;
  },

  async getSetupStatus() {
    const res = await request<SetupStatus>('/api/auth/setup-status', {}, true);
    return res.data;
  },

  async setupInitialAccounts(payload: {
    adminPassword: string;
    adminName?: string;
    customerPassword?: string;
    customerName?: string;
  }) {
    const res = await request<{ token: string; user: User; createdAccounts: string[] }>(
      '/api/auth/setup-accounts',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
    setAuthToken(res.data.token);
    return res;
  },

  async registerCustomer(payload: {
    username: string;
    password: string;
    lastName: string;
    firstName: string;
    phone: string;
    email: string;
    environment: UserEnvironment;
    organization?: string;
  }) {
    const res = await request<{ token: string; user: User }>(
      '/api/auth/register-customer',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
    setAuthToken(res.data.token);
    return res.data;
  },

  async listCustomerRequests() {
    const res = await request<ClientRequest[]>('/api/customer/requests');
    return res.data;
  },

  async respondCustomerRequest(
    id: string,
    payload: {
      action: 'accept_quote' | 'add_note' | 'update_deadline' | 'cancel';
      note?: string;
      deadline?: string;
    },
  ) {
    return request<ClientRequest>(`/api/customer/requests/${encodeURIComponent(id)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' }, true);
    } finally {
      setAuthToken(null);
    }
  },

  // Profile
  async getProfile() {
    const res = await request<User>('/api/profile');
    return res.data;
  },

  async updateProfile(payload: {
    fullName?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    environment?: UserEnvironment;
    title?: string;
    organization?: string;
    bio?: string;
  }) {
    const res = await request<User>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res;
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }) {
    return request<null>('/api/profile/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // Dashboard
  async getDashboard() {
    const res = await request<DashboardData>('/api/dashboard');
    return res.data;
  },

  // Languages
  async listLanguages(params: { search?: string; direction?: string; formality?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.direction) qs.set('direction', params.direction);
    if (params.formality) qs.set('formality', params.formality);
    const res = await request<Language[]>(`/api/languages?${qs.toString()}`);
    return res.data;
  },

  async createLanguage(payload: {
    code: string;
    name: string;
    nativeName: string;
    direction: 'ltr' | 'rtl';
    defaultFormality: 'formal' | 'neutral' | 'informal';
    scriptNote?: string;
  }) {
    return request<Language>('/api/languages', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateLanguage(id: string, payload: Partial<Language>) {
    return request<Language>(`/api/languages/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteLanguage(id: string) {
    return request<null>(`/api/languages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Dossiers
  async listDossiers(params: {
    search?: string;
    status?: string;
    priority?: string;
    domain?: string;
    sourceLangId?: string;
    targetLangId?: string;
    sort?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const res = await request<Dossier[]>(`/api/dossiers?${qs.toString()}`);
    return {
      items: res.data,
      pagination: res.pagination ?? { page: 1, limit: 20, total: res.data.length, totalPages: 1 },
    };
  },

  async getDossier(id: string) {
    const res = await request<Dossier>(`/api/dossiers/${encodeURIComponent(id)}`);
    return res.data;
  },

  async createDossier(payload: Record<string, unknown>) {
    return request<Dossier>('/api/dossiers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateDossier(id: string, payload: Record<string, unknown>) {
    return request<Dossier>(`/api/dossiers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteDossier(id: string) {
    return request<null>(`/api/dossiers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async duplicateDossier(id: string) {
    return request<Dossier>(`/api/dossiers/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    });
  },

  async bulkUpdateDossierStatus(ids: string[], status: string) {
    return request<{ updatedCount: number }>('/api/dossiers/bulk-status', {
      method: 'PATCH',
      body: JSON.stringify({ ids, status }),
    });
  },

  // Analysis
  async listAnalyses() {
    const res = await request<AnalysisSummaryItem[]>('/api/analyses');
    return res.data;
  },

  async getDossierAnalysis(id: string) {
    const res = await request<{ latest: AnalysisRecord | null; history: AnalysisRecord[] }>(
      `/api/dossiers/${encodeURIComponent(id)}/analysis`,
    );
    return res.data;
  },

  async runAnalysis(id: string, versionId?: string | null) {
    return request<AnalysisRecord>(`/api/dossiers/${encodeURIComponent(id)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ versionId: versionId ?? undefined }),
    });
  },

  // Constraints
  async listConstraints(params: {
    search?: string;
    type?: string;
    severity?: string;
    scope?: string;
    dossierId?: string;
  } = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const res = await request<Constraint[]>(`/api/constraints?${qs.toString()}`);
    return res.data;
  },

  async createConstraint(payload: Record<string, unknown>) {
    return request<Constraint>('/api/constraints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateConstraint(id: string, payload: Record<string, unknown>) {
    return request<Constraint>(`/api/constraints/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteConstraint(id: string) {
    return request<null>(`/api/constraints/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async testConstraints(payload: {
    dossierId?: string;
    sourceText?: string;
    translatedText: string;
  }) {
    const res = await request<{
      passedCount: number;
      totalCount: number;
      allPassed: boolean;
      results: ConstraintViolation[];
    }>('/api/constraints/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  // Versions
  async listVersions(params: { dossierId?: string; status?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const res = await request<TranslationVersion[]>(`/api/versions?${qs.toString()}`);
    return res.data;
  },

  async createVersion(
    dossierId: string,
    payload: {
      translatedText: string;
      changeNote: string;
      bumpType: 'minor' | 'major';
      status: 'draft' | 'review' | 'approved' | 'rejected';
      setAsActive?: boolean;
    },
  ) {
    return request<TranslationVersion>(
      `/api/dossiers/${encodeURIComponent(dossierId)}/versions`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  async updateVersion(id: string, payload: Record<string, unknown>) {
    return request<TranslationVersion>(`/api/versions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteVersion(id: string) {
    return request<null>(`/api/versions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async restoreVersion(id: string) {
    return request<{ dossierId: string; activeVersionId: string; versionNumber: string }>(
      `/api/versions/${encodeURIComponent(id)}/restore`,
      { method: 'POST' },
    );
  },

  async compareVersions(baseId: string, targetId: string) {
    const qs = new URLSearchParams({ baseId, targetId });
    const res = await request<VersionDiffResponse>(`/api/versions/compare?${qs.toString()}`);
    return res.data;
  },

  // Public Customer Portal
  async getPublicCatalog() {
    const res = await request<PublicCatalogData>('/api/public/catalog', {}, true);
    return res.data;
  },

  async submitPublicRequest(payload: {
    customerName: string;
    customerEmail: string;
    organization?: string;
    title: string;
    domain: string;
    sourceLangCode: string;
    targetLangCode: string;
    priority: string;
    deadline: string;
    sourceText: string;
    constraintsNote?: string;
  }) {
    const res = await request<ClientRequest>(
      '/api/public/requests',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
    return res;
  },

  async trackPublicRequest(code: string) {
    const res = await request<ClientRequest>(
      `/api/public/track?code=${encodeURIComponent(code)}`,
      {},
      true,
    );
    return res.data;
  },

  async translateText(payload: {
    sourceText: string;
    sourceLang: string;
    targetLang: string;
    tone?: TranslationTone;
    constraintsNote?: string;
  }) {
    const res = await request<TranslationResult>(
      '/api/translate',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
    return res.data;
  },

  // Manager Client Requests
  async listRequests(params: { status?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    const res = await request<ClientRequest[]>(`/api/requests?${qs.toString()}`);
    return res.data;
  },

  async updateRequest(
    id: string,
    payload: { status?: string; managerReply?: string; estimatedFeeVnd?: number },
  ) {
    return request<ClientRequest>(`/api/requests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async convertRequest(id: string) {
    return request<{ request: ClientRequest; dossier: Dossier }>(
      `/api/requests/${encodeURIComponent(id)}/convert`,
      { method: 'POST' },
    );
  },

  async deleteRequest(id: string) {
    return request<null>(`/api/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Admin Users Management
  async listAdminUsers(params: { search?: string; role?: string; environment?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.role) qs.set('role', params.role);
    if (params.environment) qs.set('environment', params.environment);
    const res = await request<AdminUsersResponse>(`/api/admin/users?${qs.toString()}`);
    return res.data;
  },

  async updateAdminUserRole(id: string, role: User['role']) {
    return request<User>(`/api/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },

  async deleteAdminUser(id: string) {
    return request<null>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async cleanupDemoUsers() {
    return request<{ removedCount: number }>('/api/admin/users/demo/cleanup', {
      method: 'DELETE',
    });
  },

  // Docs & Export
  async getApiContract() {
    const res = await request<ApiContractData>('/api/docs/contract', {}, true);
    return res.data;
  },

  async downloadCsv() {
    const res = await fetch('/api/export/csv', {
      headers: memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(res.status, 'EXPORT_FAILED', 'Không thể xuất tệp CSV.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ho-so-dich-thuat.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async downloadPostman() {
    const res = await fetch('/api/docs/postman');
    if (!res.ok) {
      throw new ApiError(res.status, 'EXPORT_FAILED', 'Không thể tải Postman Collection.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'DossierTranslate.postman_collection.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Customers CRM
  async listCustomers(params: { search?: string; type?: string; archived?: boolean } = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.type) qs.set('type', params.type);
    if (params.archived) qs.set('archived', '1');
    const res = await request<CustomerItem[]>(`/api/customers?${qs.toString()}`);
    return res.data;
  },

  async getCustomerDetail(id: string) {
    const res = await request<CustomerDetailData>(`/api/customers/${encodeURIComponent(id)}`);
    return res.data;
  },

  async createCustomer(payload: Partial<CustomerItem>) {
    return request<CustomerItem>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateCustomer(id: string, payload: Partial<CustomerItem>) {
    return request<CustomerItem>(`/api/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async syncCustomers() {
    return request<{ added: number }>('/api/customers/sync', { method: 'POST' });
  },

  // Quotes
  async listQuotes(params: { status?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    const res = await request<QuoteItem[]>(`/api/quotes?${qs.toString()}`);
    return res.data;
  },

  async createQuote(payload: Partial<QuoteItem>) {
    return request<QuoteItem>('/api/quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateQuote(id: string, payload: Partial<QuoteItem>) {
    return request<QuoteItem>(`/api/quotes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async convertQuote(id: string) {
    return request<{ quote: QuoteItem; dossier: Dossier }>(
      `/api/quotes/${encodeURIComponent(id)}/convert`,
      { method: 'POST' },
    );
  },

  async deleteQuote(id: string) {
    return request<null>(`/api/quotes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Finance
  async listTransactions(params: { kind?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.kind) qs.set('kind', params.kind);
    if (params.search) qs.set('search', params.search);
    const res = await request<FinanceResponse>(`/api/finance/transactions?${qs.toString()}`);
    return res.data;
  },

  async createTransaction(payload: Partial<FinanceTransactionItem>) {
    return request<FinanceTransactionItem>('/api/finance/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async adjustTransaction(id: string, payload: { notes: string; amount?: number; status?: string }) {
    return request<FinanceTransactionItem>(`/api/finance/transactions/${encodeURIComponent(id)}/adjust`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async downloadFinanceCsv() {
    const res = await fetch('/api/finance/export/csv', {
      headers: memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(res.status, 'EXPORT_FAILED', 'Không thể xuất sổ quỹ CSV.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'so-quy-dichhoso.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Handovers
  async listHandovers(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await request<HandoverItem[]>(`/api/handovers${qs}`);
    return res.data;
  },

  async createHandover(payload: Partial<HandoverItem>) {
    return request<HandoverItem>('/api/handovers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateHandoverStatus(id: string, status: HandoverStatus) {
    return request<HandoverItem>(`/api/handovers/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async deleteHandover(id: string) {
    return request<null>(`/api/handovers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Collaborators
  async listCollaborators(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    const res = await request<CollaboratorItem[]>(`/api/collaborators${qs}`);
    return res.data;
  },

  async createCollaborator(payload: Partial<CollaboratorItem>) {
    return request<CollaboratorItem>('/api/collaborators', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateCollaborator(id: string, payload: Partial<CollaboratorItem>) {
    return request<CollaboratorItem>(`/api/collaborators/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteCollaborator(id: string) {
    return request<null>(`/api/collaborators/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Calendar
  async listCalendarEvents() {
    const res = await request<CalendarEventItem[]>('/api/calendar');
    return res.data;
  },

  async createCalendarEvent(payload: Partial<CalendarEventItem>) {
    return request<CalendarEventItem>('/api/calendar', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateCalendarEvent(id: string, payload: Partial<CalendarEventItem>) {
    return request<CalendarEventItem>(`/api/calendar/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteCalendarEvent(id: string) {
    return request<null>(`/api/calendar/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Tickets
  async listTickets(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await request<SupportTicketItem[]>(`/api/tickets${qs}`);
    return res.data;
  },

  async createTicket(payload: Partial<SupportTicketItem>) {
    return request<SupportTicketItem>('/api/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateTicket(id: string, payload: Partial<SupportTicketItem>) {
    return request<SupportTicketItem>(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteTicket(id: string) {
    return request<null>(`/api/tickets/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Notifications
  async listNotifications() {
    const res = await request<{ unreadCount: number; items: NotificationItem[] }>('/api/notifications');
    return res.data;
  },

  async markNotificationRead(id: string) {
    return request<null>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  },

  async markAllNotificationsRead() {
    return request<null>('/api/notifications/read-all', { method: 'PATCH' });
  },

  // Audit logs & Settings
  async listAuditLogs(params: { entityType?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.entityType) qs.set('entityType', params.entityType);
    if (params.search) qs.set('search', params.search);
    const res = await request<AuditLogItem[]>(`/api/audit-logs?${qs.toString()}`);
    return res.data;
  },

  async getSettings() {
    const res = await request<CompanySettingsData>('/api/settings');
    return res.data;
  },

  async updateSettings(payload: Partial<CompanySettingsData>) {
    return request<CompanySettingsData>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // Android APK management
  async getAndroidAppInfo() {
    const res = await request<AndroidApkInfo>('/api/app/android-info', {}, true);
    return res.data;
  },

  async uploadAndroidApk(
    file: File,
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<{ message: string; data: AndroidApkInfo }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/app/android-apk');
      if (memoryToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${memoryToken}`);
      }
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          onProgress(evt.loaded, evt.total);
        }
      };
      xhr.onload = () => {
        try {
          const payload = JSON.parse(xhr.responseText || '{}') as {
            success?: boolean;
            code?: string;
            message?: string;
            data?: AndroidApkInfo;
          };
          if (xhr.status >= 200 && xhr.status < 300 && payload.data) {
            resolve({
              message: payload.message ?? 'Đã tải lên tệp APK thành công.',
              data: payload.data,
            });
          } else {
            reject(
              new ApiError(
                xhr.status,
                payload.code ?? 'UPLOAD_FAILED',
                payload.message ?? 'Không thể tải lên tệp APK.',
              ),
            );
          }
        } catch {
          reject(new ApiError(xhr.status, 'UPLOAD_FAILED', 'Phản hồi máy chủ không hợp lệ.'));
        }
      };
      xhr.onerror = () => {
        reject(new ApiError(0, 'NETWORK_ERROR', 'Lỗi mạng khi tải lên tệp APK.'));
      };
      xhr.send(file);
    });
  },

  async updateAndroidApkUrl(url: string) {
    const res = await request<AndroidApkInfo>('/api/app/android-apk-url', {
      method: 'PUT',
      body: JSON.stringify({ url }),
    });
    return res.data;
  },

  async deleteAndroidApk() {
    const res = await request<AndroidApkInfo>('/api/app/android-apk', {
      method: 'DELETE',
    });
    return res.data;
  },
};

export interface AndroidApkInfo {
  available: boolean;
  source: 'local' | 'external' | null;
  downloadUrl: string | null;
  fileName: string;
  sizeBytes: number | null;
  updatedAt?: string | null;
  externalUrl?: string | null;
}
