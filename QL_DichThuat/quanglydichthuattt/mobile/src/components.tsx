import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, PRIORITY_META, STATUS_META, type PublicUser } from './config';
import { api, checkIsOnline, clearToken, getToken, saveToken, setOnUnauthorized } from './services';

interface RegisterInput {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  organization?: string;
}

interface AuthContextValue {
  user: PublicUser | null;
  bootstrapping: boolean;
  isOnline: boolean;
  refreshNetwork: () => Promise<boolean>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: RegisterInput) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: PublicUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [isOnline, setIsOnline] = useState(true);

  const refreshNetwork = useCallback(async () => {
    const online = await checkIsOnline();
    setIsOnline(online);
    return online;
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => { clearToken(); setUser(null); });
    return () => setOnUnauthorized(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await refreshNetwork();
      const token = await getToken();
      if (!token) { if (active) setBootstrapping(false); return; }
      try {
        const res = await api.me();
        if (active) setUser(res.user);
      } catch (err: unknown) {
        if ((err as { status?: number })?.status === 401) await clearToken();
      } finally {
        if (active) setBootstrapping(false);
      }
    })();
    const timer = setInterval(refreshNetwork, 6000);
    return () => { active = false; clearInterval(timer); };
  }, [refreshNetwork]);

  const login = useCallback(async (id: string, pw: string) => {
    const res = await api.login(id.trim(), pw);
    await saveToken(res.token);
    setUser(res.user);
  }, []);
  const register = useCallback(async (payload: RegisterInput) => {
    const res = await api.register(payload);
    await saveToken(res.token);
    setUser(res.user);
  }, []);
  const loginDemo = useCallback(async () => {
    const res = await api.demoSession();
    await saveToken(res.token);
    setUser(res.user);
  }, []);
  const logout = useCallback(async () => {
    await api.logout();
    await clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, bootstrapping, isOnline, refreshNetwork, login, register, loginDemo, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider.');
  return ctx;
}

export function StatusBadge({ value, kind = 'status' }: { value: string; kind?: 'status' | 'priority' }) {
  const meta = (kind === 'priority' ? PRIORITY_META : STATUS_META)[value] || { label: value, bg: '#F1F5F9', color: '#475569' };
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

export function OfflineBanner() {
  const { isOnline, refreshNetwork } = useAuth();
  if (isOnline) return null;
  return (
    <View style={styles.banner}>
      <Ionicons name="cloud-offline-outline" size={16} color="#FFFFFF" />
      <Text style={styles.bannerText}>Không có kết nối mạng. Kiểm tra Wi-Fi/4G.</Text>
      <TouchableOpacity onPress={refreshNetwork} style={styles.retryChip}>
        <Text style={styles.retryChipText}>Thử lại</Text>
      </TouchableOpacity>
    </View>
  );
}

export function LoadingView({ label = 'Đang tải...' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

export function EmptyView({ icon = 'document-text-outline', title, subtitle }: { icon?: keyof typeof Ionicons.glyphMap; title: string; subtitle: string }) {
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={40} color={colors.textMuted} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.muted}>{subtitle}</Text>
    </View>
  );
}

export function ErrorRetryView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.center}>
      <Ionicons name="alert-circle-outline" size={40} color={colors.danger} />
      <Text style={[styles.title, { color: colors.danger }]}>Không thể tải dữ liệu</Text>
      <Text style={styles.muted}>{message}</Text>
      <TouchableOpacity style={styles.btn} onPress={onRetry}>
        <Text style={styles.btnText}>Thử lại</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '600' },
  banner: { backgroundColor: colors.danger, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  bannerText: { color: '#FFFFFF', fontSize: 12, flex: 1 },
  retryChip: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  retryChipText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
  muted: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  btn: { marginTop: 8, backgroundColor: colors.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
