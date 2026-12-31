import React, { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform,
  RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { EmptyView, ErrorRetryView, LoadingView, OfflineBanner, StatusBadge, useAuth } from '../components';
import { colors, ROLE_LABELS, type ClientRequestItem, type DashboardData } from '../config';
import { api, DEFAULT_API_BASE_URL, getApiBaseUrl, saveApiBaseUrl, scheduleDossierReminder } from '../services';

export function LoginScreen() {
  const { login, register, loginDemo } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_BASE_URL);

  useEffect(() => { getApiBaseUrl().then(setServerUrl); }, []);

  async function onSubmit() {
    if (mode === 'login') {
      if (!identifier.trim() || !password) return Alert.alert('Thiếu thông tin', 'Nhập TK/Email và mật khẩu.');
      setLoading(true);
      try { await login(identifier, password); }
      catch (e) { Alert.alert('Đăng nhập thất bại', e instanceof Error ? e.message : 'Thử lại.'); }
      finally { setLoading(false); }
      return;
    }
    if (!identifier.trim() || password.length < 6 || !lastName.trim() || !firstName.trim() || !phone.trim() || !email.trim()) {
      return Alert.alert('Thiếu thông tin', 'Điền đủ TK, MK (>=6), Họ, Tên, SĐT và Email.');
    }
    setLoading(true);
    try { await register({ username: identifier.trim(), password, lastName: lastName.trim(), firstName: firstName.trim(), phone: phone.trim(), email: email.trim(), organization: organization.trim() || undefined }); }
    catch (e) { Alert.alert('Đăng ký thất bại', e instanceof Error ? e.message : 'Thử lại.'); }
    finally { setLoading(false); }
  }

  async function onDemo() {
    setDemoLoading(true);
    try { await loginDemo(); }
    catch (e) { Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không mở được bản dùng thử.'); }
    finally { setDemoLoading(false); }
  }

  async function onSaveUrl() {
    if (!serverUrl.trim().startsWith('http')) return Alert.alert('Sai URL', 'Phải bắt đầu bằng http:// hoặc https://');
    await saveApiBaseUrl(serverUrl);
    Alert.alert('Đã lưu', serverUrl.trim());
    setShowServer(false);
  }

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={s.loginScroll} keyboardShouldPersistTaps="handled">
        <View style={s.brand}>
          <View style={s.logoBox}><Ionicons name="language" size={28} color="#FFF" /></View>
          <Text style={s.brandTitle}>DịchHồSơ Mobile</Text>
          <Text style={s.muted}>Đồng bộ trực tiếp Web & Android</Text>
        </View>
        <View style={s.card}>
          <View style={s.tabs}>
            {(['login', 'register'] as const).map((t) => (
              <TouchableOpacity key={t} style={[s.tab, mode === t && s.tabActive]} onPress={() => setMode(t)}>
                <Text style={[s.tabText, mode === t && s.tabTextActive]}>{t === 'login' ? 'Đăng nhập' : 'Đăng ký'}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.label}>{mode === 'login' ? 'TK / Email' : 'Tên đăng nhập (TK)'}</Text>
          <TextInput style={s.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" placeholder="Nhập TK hoặc email" />
          <Text style={s.label}>Mật khẩu</Text>
          <TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="Nhập mật khẩu" />
          {mode === 'register' && (
            <>
              <View style={s.row}>
                <View style={{ flex: 1 }}><Text style={s.label}>Họ</Text><TextInput style={s.input} value={lastName} onChangeText={setLastName} /></View>
                <View style={{ flex: 1 }}><Text style={s.label}>Tên</Text><TextInput style={s.input} value={firstName} onChangeText={setFirstName} /></View>
              </View>
              <Text style={s.label}>SĐT</Text><TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
              <Text style={s.label}>Email</Text><TextInput style={s.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
              <Text style={s.label}>Đơn vị / Trường</Text><TextInput style={s.input} value={organization} onChangeText={setOrganization} />
            </>
          )}
          <TouchableOpacity style={s.primaryBtn} onPress={onSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color="#FFF" /> : <Text style={s.primaryText}>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={s.demoBtn} onPress={onDemo} disabled={demoLoading}>
            {demoLoading ? <ActivityIndicator color={colors.primaryDark} /> : <Text style={s.demoText}>Dùng thử ngay (dữ liệu mẫu)</Text>}
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={s.linkBtn} onPress={() => setShowServer((v) => !v)}>
          <Text style={s.muted}>Cấu hình URL máy chủ API</Text>
        </TouchableOpacity>
        {showServer && (
          <View style={[s.card, { marginTop: 8, gap: 8 }]}>
            <TextInput style={s.input} value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" />
            <TouchableOpacity style={[s.primaryBtn, { marginTop: 0, backgroundColor: colors.navy }]} onPress={onSaveUrl}>
              <Text style={s.primaryText}>Lưu URL</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function DashboardScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (ref = false) => {
    ref ? setRefreshing(true) : setLoading(true);
    setError(null);
    try { setData(await api.getDashboard()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Lỗi tải tổng quan.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(false); }, [load]));

  if (loading && !data) return <LoadingView label="Đang tải tổng quan..." />;
  if (error && !data) return <ErrorRetryView message={error} onRetry={() => load(false)} />;
  const k = data!.summary;

  return (
    <View style={s.root}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}>
        <View style={s.hero}>
          <Text style={s.heroTitle}>Xin chào, {user?.fullName}</Text>
          <Text style={s.heroSub}>Đồng bộ trực tiếp DịchHồSơ</Text>
          <TouchableOpacity style={s.heroBtn} onPress={() => navigation.navigate('DossierForm', {})}>
            <Text style={s.heroBtnText}>+ Tạo hồ sơ mới</Text>
          </TouchableOpacity>
        </View>
        <View style={s.kpiGrid}>
          {[
            ['Tổng hồ sơ', k.totalDossiers, colors.navy],
            ['Đang xử lý', k.activeCount, colors.info],
            ['Đã duyệt', k.approvedCount, colors.success],
            ['Khẩn cấp', k.urgentCount, colors.danger],
          ].map(([label, val, color]) => (
            <View key={String(label)} style={s.kpiCard}>
              <Text style={s.muted}>{label}</Text>
              <Text style={[s.kpiVal, { color: String(color) }]}>{val}</Text>
            </View>
          ))}
        </View>
        <Text style={s.section}>Hạn hoàn thành sắp tới</Text>
        {data!.upcomingDeadlines.length === 0 ? (
          <View style={s.card}><Text style={s.muted}>Không có hồ sơ sắp đến hạn.</Text></View>
        ) : data!.upcomingDeadlines.map((item) => (
          <TouchableOpacity key={item.id} style={[s.card, { marginBottom: 10 }]} onPress={() => navigation.navigate('DossierDetail', { dossierId: item.id })}>
            <View style={s.rowBetween}>
              <Text style={s.code}>{item.code}</Text>
              <StatusBadge value={item.priority} kind="priority" />
            </View>
            <Text style={s.itemTitle}>{item.title}</Text>
            <Text style={s.muted}>{item.pairLabel} · Hạn {item.deadline}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

export function RequestsScreen() {
  const { user } = useAuth();
  const isCustomer = user?.role === 'customer';
  const [items, setItems] = useState<ClientRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (ref = false) => {
    ref ? setRefreshing(true) : setLoading(true);
    setError(null);
    try { setItems(isCustomer ? await api.listCustomerRequests() : await api.listManagerRequests()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Lỗi tải yêu cầu.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [isCustomer]);

  useFocusEffect(useCallback(() => { load(false); }, [load]));

  return (
    <View style={s.root}>
      <OfflineBanner />
      {loading && items.length === 0 ? <LoadingView /> : error && items.length === 0 ? <ErrorRetryView message={error} onRetry={() => load(false)} /> : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={items.length === 0 ? { flex: 1 } : s.pad}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
          ListEmptyComponent={<EmptyView icon="mail-open-outline" title="Chưa có yêu cầu nào" subtitle="Yêu cầu từ cổng khách hàng sẽ hiện ở đây." />}
          renderItem={({ item }) => (
            <View style={[s.card, { marginBottom: 10 }]}>
              <View style={s.rowBetween}>
                <Text style={s.code}>{item.trackingCode}</Text>
                <StatusBadge value={item.status} />
              </View>
              <Text style={s.itemTitle}>{item.title}</Text>
              <Text style={s.muted}>{item.customerName} · {item.sourceLangCode.toUpperCase()}→{item.targetLangCode.toUpperCase()} · Hạn {item.deadline}</Text>
              <Text style={[s.muted, { color: colors.navy, fontWeight: '700', marginTop: 4 }]}>
                {item.estimatedFeeVnd.toLocaleString('vi-VN')} đ ({item.wordCount.toLocaleString('vi-VN')} từ)
              </Text>
              {item.managerReply ? <Text style={[s.muted, { color: colors.primaryDark, marginTop: 6 }]}>{item.managerReply}</Text> : null}
            </View>
          )}
        />
      )}
    </View>
  );
}

export function ProfileScreen() {
  const { user, setUser, logout, isOnline } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [baseUrl, setBaseUrl] = useState('');
  const [health, setHealth] = useState('Chưa kiểm tra');
  const [saving, setSaving] = useState(false);

  useEffect(() => { getApiBaseUrl().then(setBaseUrl); }, []);

  async function onSave() {
    if (fullName.trim().length < 2) return Alert.alert('Tên quá ngắn', 'Nhập ít nhất 2 ký tự.');
    setSaving(true);
    try {
      setUser(await api.updateProfile({ fullName: fullName.trim(), organization: organization.trim() || undefined, phone: phone.trim() || undefined }));
      Alert.alert('Đã lưu', 'Cập nhật hồ sơ thành công.');
    } catch (e) { Alert.alert('Lỗi', e instanceof Error ? e.message : 'Thử lại.'); }
    finally { setSaving(false); }
  }

  async function onHealth() {
    try {
      const r = await api.checkHealth();
      setHealth(`OK · ${r.database.mode} (${r.database.mongoStatus})`);
    } catch (e) { setHealth(e instanceof Error ? e.message : 'Lỗi kết nối.'); }
  }

  async function onNoti() {
    const ok = await scheduleDossierReminder('TEST', 'Thông báo kiểm thử DịchHồSơ', 'Hôm nay', 3);
    Alert.alert(ok ? 'Đã đặt lịch' : 'Thiếu quyền', ok ? 'Thông báo hiện sau 3 giây.' : 'Hãy bật quyền thông báo.');
  }

  return (
    <View style={s.root}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={[s.pad, { gap: 12 }]}>
        <View style={s.hero}>
          <Text style={s.heroTitle}>{user?.fullName}</Text>
          <Text style={s.heroSub}>{user?.email} · {ROLE_LABELS[user?.role || ''] || user?.role}</Text>
        </View>
        <View style={s.card}>
          <Text style={s.section}>Hồ sơ cá nhân</Text>
          <Text style={s.label}>Họ và tên</Text><TextInput style={s.input} value={fullName} onChangeText={setFullName} />
          <Text style={s.label}>Đơn vị / Trường</Text><TextInput style={s.input} value={organization} onChangeText={setOrganization} />
          <Text style={s.label}>SĐT</Text><TextInput style={s.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <TouchableOpacity style={s.primaryBtn} onPress={onSave} disabled={saving}>
            {saving ? <ActivityIndicator color="#FFF" /> : <Text style={s.primaryText}>Lưu thông tin</Text>}
          </TouchableOpacity>
        </View>
        <View style={s.card}>
          <Text style={s.section}>Kết nối & Thiết bị</Text>
          <Text style={s.muted}>Mạng: {isOnline ? 'Trực tuyến' : 'Ngoại tuyến'} · API: {baseUrl}</Text>
          <Text style={s.muted}>Trạng thái: {health}</Text>
          <TouchableOpacity style={s.outlineBtn} onPress={onHealth}><Text style={s.outlineText}>Kiểm tra /api/health</Text></TouchableOpacity>
          <TouchableOpacity style={s.outlineBtn} onPress={onNoti}><Text style={[s.outlineText, { color: colors.primaryDark }]}>Thử thông báo cục bộ Android</Text></TouchableOpacity>
        </View>
        <TouchableOpacity style={[s.primaryBtn, { backgroundColor: colors.danger, marginTop: 4 }]} onPress={() => Alert.alert('Đăng xuất', 'Xóa token khỏi thiết bị?', [{ text: 'Hủy' }, { text: 'Đăng xuất', style: 'destructive', onPress: logout }])}>
          <Text style={s.primaryText}>Đăng xuất an toàn</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 16, paddingBottom: 32 },
  loginScroll: { padding: 20, paddingTop: 48 },
  brand: { alignItems: 'center', marginBottom: 20 },
  logoBox: { width: 54, height: 54, borderRadius: 14, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  brandTitle: { fontSize: 22, fontWeight: '800', color: colors.navy },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border },
  tabs: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 10, padding: 4, marginBottom: 12 },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: colors.surface },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: colors.navy, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', color: colors.navy, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: colors.text, backgroundColor: '#FFF' },
  row: { flexDirection: 'row', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  primaryBtn: { marginTop: 16, backgroundColor: colors.primary, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  primaryText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  demoBtn: { marginTop: 10, borderWidth: 1, borderColor: '#99F6E4', backgroundColor: '#F0FDFA', paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  demoText: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
  linkBtn: { marginTop: 14, alignItems: 'center' },
  hero: { backgroundColor: colors.navy, borderRadius: 16, padding: 16, marginBottom: 12 },
  heroTitle: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  heroSub: { color: '#CBD5E1', fontSize: 12, marginTop: 3 },
  heroBtn: { marginTop: 12, alignSelf: 'flex-start', backgroundColor: '#99F6E4', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  heroBtnText: { color: colors.navy, fontWeight: '700', fontSize: 13 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  kpiCard: { width: '48.3%', backgroundColor: colors.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border },
  kpiVal: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  section: { fontSize: 14, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  code: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  itemTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 5, marginBottom: 3 },
  muted: { fontSize: 12, color: colors.textMuted },
  outlineBtn: { marginTop: 8, borderWidth: 1, borderColor: colors.border, paddingVertical: 10, borderRadius: 10, alignItems: 'center', backgroundColor: '#F8FAFC' },
  outlineText: { fontSize: 13, fontWeight: '700', color: colors.navy },
});
