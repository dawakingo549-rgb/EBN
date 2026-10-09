import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from '@/components/native';
import { isPreviewMode } from '@/lib/demo-mode';
import { getMyNotifications, markMyNotificationRead, type AppNotification } from '@/lib/notifications';
import { useAppSettings } from '@/lib/app-settings';

function displayTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function iconFor(kind: AppNotification['kind']) {
  if (kind === 'estimate') return 'ETB';
  if (kind === 'approval') return '✓';
  if (kind === 'message') return '✉';
  if (kind === 'status') return '↻';
  return '▣';
}

export default function NotificationsScreen() {
  const { settings } = useAppSettings();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!settings.notificationsEnabled) { setItems([]); setLoadError(''); setLoading(false); return; }
    setLoading(true);
    setLoadError('');
    try {
      setItems(await getMyNotifications());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, [settings.notificationsEnabled]);

  useFocusEffect(useCallback(() => { void loadNotifications(); }, [loadNotifications]));

  async function markRead(item: AppNotification) {
    if (item.is_read) return;
    setUpdatingId(item.id);
    try {
      await markMyNotificationRead(item.id);
      setItems((current) => current.map((notification) => notification.id === item.id ? { ...notification, is_read: true } : notification));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not mark notification as read.');
    } finally {
      setUpdatingId(null);
    }
  }

  const unreadCount = items.filter((item) => !item.is_read).length;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <Text style={styles.title}>Notifications</Text>
            <Text style={styles.subtitle}>Estimate approvals, repair progress, and messages from your technician.</Text>
          </View>
          {unreadCount > 0 ? <View style={styles.unreadCount}><Text style={styles.unreadCountText}>{unreadCount} new</Text></View> : null}
        </View>

        {isPreviewMode() ? <Text style={styles.previewNotice}>Preview mode · Technician updates and messages use sample data and are not sent to Supabase.</Text> : null}
        {!settings.notificationsEnabled ? <Text style={styles.disabledNotice}>In-app service notifications are turned off. Turn them on from Profile → Settings to see repair updates here.</Text> : null}
        {loading ? <ActivityIndicator color="#1768E8" style={styles.loader} /> : null}
        {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}

        {settings.notificationsEnabled && !loading && !loadError && items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>♧</Text>
            <Text style={styles.emptyTitle}>You’re all caught up</Text>
            <Text style={styles.emptyText}>When a technician sends an estimate, repair update, or message, it will appear here.</Text>
          </View>
        ) : null}

        {items.map((item) => (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}. ${item.body}`} onPress={() => void markRead(item)} style={[styles.card, !item.is_read && styles.unreadCard]}>
            <View style={[styles.iconCircle, item.kind === 'message' && styles.messageCircle, item.kind === 'approval' && styles.approvalCircle]}>
              <Text style={[styles.iconText, item.kind === 'estimate' && styles.estimateIconText]}>{iconFor(item.kind)}</Text>
            </View>
            <View style={styles.info}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                {!item.is_read ? <View style={styles.unreadDot} /> : null}
              </View>
              <Text style={styles.message}>{item.body}</Text>
              <Text style={styles.time}>{displayTime(item.created_at)}</Text>
            </View>
            {updatingId === item.id ? <ActivityIndicator color="#1768E8" size="small" /> : null}
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, padding: 20, paddingBottom: 28 },
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 8, marginBottom: 20 },
  headingCopy: { flex: 1, paddingRight: 10 },
  title: { color: '#14284B', fontSize: 25, fontWeight: '800' },
  subtitle: { color: '#8491A5', fontSize: 14, lineHeight: 20, marginTop: 6 },
  unreadCount: { backgroundColor: '#EAF2FF', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 7 },
  unreadCountText: { color: '#1768E8', fontSize: 11, fontWeight: '800' },
  previewNotice: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 14 },
  disabledNotice: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 14 },
  loader: { marginTop: 24 },
  error: { color: '#A3261A', backgroundColor: '#FDE8E7', borderRadius: 12, padding: 13, fontSize: 12, lineHeight: 18, marginBottom: 14 },
  emptyCard: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, padding: 24, marginTop: 8 },
  emptyIcon: { color: '#1768E8', fontSize: 30, marginBottom: 8 },
  emptyTitle: { color: '#14284B', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: '#8491A5', fontSize: 13, lineHeight: 19, marginTop: 7, textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, padding: 15, marginBottom: 11 },
  unreadCard: { borderColor: '#B7D2FB', backgroundColor: '#FCFDFF' },
  iconCircle: { width: 39, height: 39, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF2FF', marginRight: 12 },
  messageCircle: { backgroundColor: '#E9F7F2' },
  approvalCircle: { backgroundColor: '#E7F6EC' },
  iconText: { color: '#1768E8', fontSize: 19, fontWeight: '800' },
  estimateIconText: { fontSize: 10, letterSpacing: -0.5 },
  info: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardTitle: { color: '#14284B', fontSize: 14, fontWeight: '800', flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#1768E8' },
  message: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 5 },
  time: { color: '#9AA6B6', fontSize: 10, marginTop: 8 },
});
