import type {
  AdminUsersResponse,
  AnalysisRecord,
  AnalysisSummaryItem,
  ApiContractData,
  ClientRequest,
  Constraint,
  ConstraintViolation,
  DashboardData,
  Dossier,
  Language,
  PublicCatalogData,
  SetupStatus,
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
};
