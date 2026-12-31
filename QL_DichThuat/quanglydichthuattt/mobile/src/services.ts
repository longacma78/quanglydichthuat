import axios, { AxiosError } from 'axios';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { ClientRequestItem, DashboardData, DossierItem, DossierPayload, Language, PublicUser } from './config';

// ---------- Secure Storage ----------
const TOKEN_KEY = 'dichhoso_auth_token';
const BASE_URL_KEY = 'dichhoso_api_base_url';
export const DEFAULT_API_BASE_URL = 'https://quanglydichthuat.onrender.com';

export async function saveToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}
export async function getToken(): Promise<string | null> {
  try { return await SecureStore.getItemAsync(TOKEN_KEY); } catch { return null; }
}
export async function clearToken() {
  try { await SecureStore.deleteItemAsync(TOKEN_KEY); } catch { /* ignore */ }
}
export async function saveApiBaseUrl(url: string) {
  await SecureStore.setItemAsync(BASE_URL_KEY, url.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL);
}
export async function getApiBaseUrl(): Promise<string> {
  try {
    const saved = await SecureStore.getItemAsync(BASE_URL_KEY);
    return saved?.trim() ? saved.trim().replace(/\/+$/, '') : DEFAULT_API_BASE_URL;
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

// ---------- Device Features (Network, Notifications, Camera) ----------
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function checkIsOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return Boolean(state.isConnected && state.isInternetReachable !== false);
  } catch {
    return true;
  }
}

export async function scheduleDossierReminder(code: string, title: string, deadline: string, delaySeconds = 5) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('dossier-reminders', {
      name: 'Nhắc hạn hồ sơ dịch',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  const granted = existing.status === 'granted' || (await Notifications.requestPermissionsAsync()).status === 'granted';
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: `Nhắc hạn ${code}`, body: `Hồ sơ "${title}" có hạn ${deadline}.`, data: { code } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySeconds },
  });
  return true;
}

export async function pickReferenceImage(useCamera: boolean): Promise<string | null> {
  const perm = useCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (perm.status !== 'granted') {
    throw new Error(useCamera ? 'Bạn chưa cấp quyền camera.' : 'Bạn chưa cấp quyền thư viện ảnh.');
  }
  const res = useCamera
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  return res.canceled || !res.assets?.[0]?.uri ? null : res.assets[0].uri;
}

// ---------- REST API Client ----------
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized: (() => void) | null = null;
export const setOnUnauthorized = (cb: (() => void) | null) => { onUnauthorized = cb; };

const client = axios.create({ baseURL: DEFAULT_API_BASE_URL, timeout: 15000, headers: { 'Content-Type': 'application/json' } });

client.interceptors.request.use(async (config) => {
  config.baseURL = await getApiBaseUrl();
  const token = await getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function toApiError(err: unknown): ApiError {
  if (axios.isAxiosError(err)) {
    const e = err as AxiosError<{ code?: string; message?: string }>;
    if (!e.response) {
      return new ApiError(0, e.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR', 'Không thể kết nối máy chủ. Hãy kiểm tra Wi-Fi/4G.');
    }
    if (e.response.status === 401 && onUnauthorized && !e.config?.url?.includes('/auth/login')) onUnauthorized();
    return new ApiError(e.response.status, e.response.data?.code || `HTTP_${e.response.status}`, e.response.data?.message || `Lỗi HTTP ${e.response.status}`);
  }
  return new ApiError(0, 'UNKNOWN', err instanceof Error ? err.message : 'Lỗi không xác định.');
}

async function req<T>(fn: () => Promise<{ data: { data: T } }>): Promise<T> {
  try { return (await fn()).data.data; } catch (err) { throw toApiError(err); }
}

export const api = {
  async checkHealth() {
    try { return (await client.get('/api/health')).data; } catch (err) { throw toApiError(err); }
  },
  login: (identifier: string, password: string) => req<{ token: string; user: PublicUser }>(() => client.post('/api/auth/login', { identifier, password })),
  register: (payload: { username: string; password: string; firstName: string; lastName: string; email: string; phone: string; organization?: string }) =>
    req<{ token: string; user: PublicUser }>(() => client.post('/api/auth/register', { ...payload, environment: 'student' })),
  demoSession: () => req<{ token: string; user: PublicUser }>(() => client.post('/api/auth/demo')),
  me: () => req<{ user: PublicUser }>(() => client.get('/api/auth/me')),
  async logout() { try { await client.post('/api/auth/logout'); } catch { /* ignore */ } },
  updateProfile: (payload: { fullName: string; organization?: string; phone?: string }) => req<PublicUser>(() => client.put('/api/profile', payload)),
  getDashboard: () => req<DashboardData>(() => client.get('/api/dashboard')),
  getLanguages: () => req<Language[]>(() => client.get('/api/languages')),
  async listDossiers(params: { search?: string; status?: string; page?: number; limit?: number }) {
    try {
      const res = await client.get('/api/dossiers', { params });
      return (res.data.data || []) as DossierItem[];
    } catch (err) { throw toApiError(err); }
  },
  getDossier: (id: string) => req<DossierItem>(() => client.get(`/api/dossiers/${id}`)),
  createDossier: (payload: DossierPayload) => req<DossierItem>(() => client.post('/api/dossiers', payload)),
  updateDossier: (id: string, payload: Partial<DossierPayload>) => req<DossierItem>(() => client.put(`/api/dossiers/${id}`, payload)),
  async deleteDossier(id: string) { try { await client.delete(`/api/dossiers/${id}`); } catch (err) { throw toApiError(err); } },
  listManagerRequests: () => req<ClientRequestItem[]>(() => client.get('/api/requests')),
  listCustomerRequests: () => req<ClientRequestItem[]>(() => client.get('/api/customer/requests')),
};
