import React, { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Platform,
  RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { EmptyView, ErrorRetryView, LoadingView, OfflineBanner, StatusBadge } from '../components';
import {
  colors, DOMAIN_LABELS,
  type DossierDomain, type DossierItem, type DossierPriority, type DossierStatus, type Language,
} from '../config';
import { api, pickReferenceImage, scheduleDossierReminder } from '../services';

const FILTERS = [
  { key: '', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ dịch' },
  { key: 'in_progress', label: 'Đang dịch' },
  { key: 'review', label: 'Chờ duyệt' },
  { key: 'approved', label: 'Đã duyệt' },
];
const DOMAINS: DossierDomain[] = ['technical', 'business', 'legal', 'medical', 'ui_ux', 'academic', 'marketing'];
const PRIORITIES: Array<{ key: DossierPriority; label: string }> = [
  { key: 'low', label: 'Thấp' },
  { key: 'medium', label: 'Trung bình' },
  { key: 'high', label: 'Cao' },
  { key: 'urgent', label: 'Khẩn cấp' },
];

export function DossiersScreen() {
  const navigation = useNavigation<any>();
  const [items, setItems] = useState<DossierItem[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (opts?: { refresh?: boolean; q?: string; st?: string }) => {
    opts?.refresh ? setRefreshing(true) : setLoading(true);
    setError(null);
    try {
      setItems(await api.listDossiers({ search: (opts?.q ?? search).trim() || undefined, status: (opts?.st ?? status) || undefined, page: 1, limit: 30 }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được hồ sơ.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, [search, status]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={s.root}>
      <OfflineBanner />
      <View style={s.searchWrap}>
        <View style={s.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput style={s.searchInput} value={search} onChangeText={setSearch} placeholder="Tìm mã HS, tiêu đề, KH..." onSubmitEditing={() => load({ q: search })} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {FILTERS.map((f) => (
            <TouchableOpacity key={f.key || 'all'} style={[s.chip, status === f.key && s.chipActive]} onPress={() => { setStatus(f.key); load({ st: f.key }); }}>
              <Text style={[s.chipText, status === f.key && s.chipTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      {loading && items.length === 0 ? <LoadingView /> : error && items.length === 0 ? <ErrorRetryView message={error} onRetry={() => load()} /> : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.id}
          contentContainerStyle={items.length === 0 ? { flex: 1 } : { padding: 16, paddingBottom: 88 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load({ refresh: true })} />}
          ListEmptyComponent={<EmptyView title="Chưa có hồ sơ" subtitle="Đổi bộ lọc hoặc bấm + để tạo hồ sơ mới." />}
          renderItem={({ item }) => (
            <TouchableOpacity style={s.card} onPress={() => navigation.navigate('DossierDetail', { dossierId: item.id })}>
              <View style={s.rowBetween}><Text style={s.code}>{item.code}</Text><StatusBadge value={item.status} /></View>
              <Text style={s.title} numberOfLines={2}>{item.title}</Text>
              <View style={s.rowBetween}>
                <StatusBadge value={item.priority} kind="priority" />
                <Text style={s.muted}>{DOMAIN_LABELS[item.domain] || item.domain} · Hạn {item.deadline}</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
      <TouchableOpacity style={s.fab} onPress={() => navigation.navigate('DossierForm', {})}>
        <Ionicons name="add" size={28} color="#FFF" />
      </TouchableOpacity>
    </View>
  );
}

export function DossierDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [item, setItem] = useState<DossierItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setItem(await api.getDossier(route.params?.dossierId)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không tải được hồ sơ.'); }
    finally { setLoading(false); }
  }, [route.params?.dossierId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function changeStatus(next: DossierStatus) {
    if (!item || item.status === next) return;
    setBusy(true);
    try { await api.updateDossier(item.id, { status: next }); setItem({ ...item, status: next }); Alert.alert('Đã đồng bộ', 'Trạng thái đã cập nhật trên Website.'); }
    catch (e) { Alert.alert('Lỗi', e instanceof Error ? e.message : 'Thử lại.'); }
    finally { setBusy(false); }
  }

  async function onPhoto(useCam: boolean) {
    try { const uri = await pickReferenceImage(useCam); if (uri) setPhotoUri(uri); }
    catch (e) { Alert.alert('Lỗi ảnh', e instanceof Error ? e.message : 'Thử lại.'); }
  }

  async function onRemind() {
    if (!item) return;
    const ok = await scheduleDossierReminder(item.code, item.title, item.deadline, 5);
    Alert.alert(ok ? 'Đã đặt nhắc hạn' : 'Thiếu quyền', ok ? 'Thông báo hiện sau 5 giây.' : 'Hãy bật quyền thông báo.');
  }

  if (loading && !item) return <LoadingView />;
  if (error || !item) return <ErrorRetryView message={error || 'Không tìm thấy hồ sơ.'} onRetry={load} />;

  return (
    <View style={s.root}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <View style={s.card}>
          <View style={s.rowBetween}><Text style={s.code}>{item.code}</Text><StatusBadge value={item.priority} kind="priority" /></View>
          <Text style={[s.title, { fontSize: 17 }]}>{item.title}</Text>
          <Text style={s.muted}>Hạn: {item.deadline} · {DOMAIN_LABELS[item.domain] || item.domain}</Text>
          <View style={{ marginTop: 8 }}><StatusBadge value={item.status} /></View>
        </View>
        <View style={s.card}>
          <Text style={s.section}>Đổi trạng thái nhanh</Text>
          <View style={s.chipWrap}>
            {FILTERS.slice(1).map((f) => (
              <TouchableOpacity key={f.key} disabled={busy} style={[s.chip, item.status === f.key && { backgroundColor: colors.primary }]} onPress={() => changeStatus(f.key as DossierStatus)}>
                <Text style={[s.chipText, item.status === f.key && s.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <View style={s.card}>
          <Text style={s.section}>Nội dung văn bản nguồn</Text>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{item.sourceText}</Text>
        </View>
        <View style={s.card}>
          <Text style={s.section}>Thiết bị Android</Text>
          <TouchableOpacity style={s.deviceBtn} onPress={onRemind}><Text style={s.deviceText}>Đặt thông báo nhắc hạn (5s)</Text></TouchableOpacity>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={[s.deviceBtn, { flex: 1 }]} onPress={() => onPhoto(true)}><Text style={s.deviceText}>Chụp ảnh</Text></TouchableOpacity>
            <TouchableOpacity style={[s.deviceBtn, { flex: 1 }]} onPress={() => onPhoto(false)}><Text style={s.deviceText}>Chọn ảnh</Text></TouchableOpacity>
          </View>
          {photoUri && <Image source={{ uri: photoUri }} style={{ width: '100%', height: 180, borderRadius: 10, marginTop: 8 }} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity style={[s.actionBtn, { backgroundColor: colors.navy }]} onPress={() => navigation.navigate('DossierForm', { dossier: item })}>
            <Text style={s.actionText}>Chỉnh sửa</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.actionBtn, { backgroundColor: colors.danger }]} onPress={() => Alert.alert('Xóa hồ sơ?', item.code, [{ text: 'Hủy' }, { text: 'Xóa', style: 'destructive', onPress: async () => { await api.deleteDossier(item.id); navigation.goBack(); } }])}>
            <Text style={s.actionText}>Xóa</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

export function DossierFormScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const editing: DossierItem | undefined = route.params?.dossier;
  const [languages, setLanguages] = useState<Language[]>([]);
  const [title, setTitle] = useState(editing?.title || '');
  const [domain, setDomain] = useState<DossierDomain>(editing?.domain || 'technical');
  const [sourceLangId, setSourceLangId] = useState(editing?.sourceLangId || '');
  const [targetLangId, setTargetLangId] = useState(editing?.targetLangId || '');
  const [priority, setPriority] = useState<DossierPriority>(editing?.priority || 'medium');
  const [deadline, setDeadline] = useState(editing?.deadline || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [clientName, setClientName] = useState(editing?.clientName || '');
  const [sourceText, setSourceText] = useState(editing?.sourceText || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: editing ? 'Sửa hồ sơ' : 'Tạo hồ sơ mới' });
    api.getLanguages().then((list) => {
      setLanguages(list);
      if (!editing && list.length >= 2) {
        setSourceLangId((p) => p || list[0].id);
        setTargetLangId((p) => p || list[1].id);
      }
    }).catch(() => {});
  }, [editing, navigation]);

  async function onSave() {
    if (title.trim().length < 3 || sourceText.trim().length < 5 || !sourceLangId || sourceLangId === targetLangId) {
      return Alert.alert('Thiếu thông tin', 'Kiểm tra tiêu đề, ngôn ngữ khác nhau và văn bản nguồn.');
    }
    setSaving(true);
    try {
      const payload = { title: title.trim(), domain, sourceLangId, targetLangId, priority, status: (editing?.status || 'pending') as DossierStatus, deadline: deadline.trim(), clientName: clientName.trim() || undefined, sourceText: sourceText.trim() };
      editing ? await api.updateDossier(editing.id, payload) : await api.createDossier(payload);
      navigation.goBack();
    } catch (e) { Alert.alert('Lỗi lưu', e instanceof Error ? e.message : 'Thử lại.'); }
    finally { setSaving(false); }
  }

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
        <Text style={s.label}>Tiêu đề *</Text><TextInput style={s.input} value={title} onChangeText={setTitle} />
        <Text style={s.label}>Lĩnh vực</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {DOMAINS.map((d) => <TouchableOpacity key={d} style={[s.chip, domain === d && s.chipActive]} onPress={() => setDomain(d)}><Text style={[s.chipText, domain === d && s.chipTextActive]}>{DOMAIN_LABELS[d]}</Text></TouchableOpacity>)}
        </ScrollView>
        <Text style={s.label}>Ngôn ngữ nguồn *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {languages.map((l) => <TouchableOpacity key={`s-${l.id}`} style={[s.chip, sourceLangId === l.id && s.chipActive]} onPress={() => setSourceLangId(l.id)}><Text style={[s.chipText, sourceLangId === l.id && s.chipTextActive]}>{l.code.toUpperCase()}</Text></TouchableOpacity>)}
        </ScrollView>
        <Text style={s.label}>Ngôn ngữ đích *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {languages.map((l) => <TouchableOpacity key={`t-${l.id}`} style={[s.chip, targetLangId === l.id && s.chipActive]} onPress={() => setTargetLangId(l.id)}><Text style={[s.chipText, targetLangId === l.id && s.chipTextActive]}>{l.code.toUpperCase()}</Text></TouchableOpacity>)}
        </ScrollView>
        <Text style={s.label}>Ưu tiên</Text>
        <View style={s.chipWrap}>{PRIORITIES.map((p) => <TouchableOpacity key={p.key} style={[s.chip, priority === p.key && s.chipActive]} onPress={() => setPriority(p.key)}><Text style={[s.chipText, priority === p.key && s.chipTextActive]}>{p.label}</Text></TouchableOpacity>)}</View>
        <Text style={s.label}>Hạn (YYYY-MM-DD) *</Text><TextInput style={s.input} value={deadline} onChangeText={setDeadline} />
        <Text style={s.label}>Khách hàng</Text><TextInput style={s.input} value={clientName} onChangeText={setClientName} />
        <Text style={s.label}>Văn bản nguồn *</Text><TextInput style={[s.input, { minHeight: 110 }]} value={sourceText} onChangeText={setSourceText} multiline textAlignVertical="top" />
        <TouchableOpacity style={s.saveBtn} onPress={onSave} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFF" /> : <Text style={s.actionText}>{editing ? 'Lưu cập nhật' : 'Tạo hồ sơ'}</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  searchWrap: { backgroundColor: colors.surface, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, gap: 8 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: 0 },
  chips: { gap: 8, paddingTop: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  chipTextActive: { color: '#FFF' },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  title: { fontSize: 15, fontWeight: '700', color: colors.text, marginVertical: 6 },
  section: { fontSize: 13, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  muted: { fontSize: 12, color: colors.textMuted },
  fab: { position: 'absolute', right: 18, bottom: 20, width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  deviceBtn: { backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginBottom: 8 },
  deviceText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  actionText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  label: { fontSize: 12, fontWeight: '700', color: colors.navy, marginTop: 12, marginBottom: 5 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.text },
  saveBtn: { marginTop: 18, backgroundColor: colors.primary, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
});
