import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from '@/components/native';
import { TechnicianNav } from '@/components/technician-nav';
import { supabase } from '@/lib/supabase';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

type NotificationRow = { id: string; created_at?: string; [key: string]: unknown };

function pickText(row: NotificationRow, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return '';
}

function isRead(row: NotificationRow) {
  if (typeof row.is_read === 'boolean') return row.is_read;
  if (typeof row.read === 'boolean') return row.read;
  return Boolean(row.read_at);
}

export default function TechnicianNotificationsScreen() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      if (!supabase) throw new Error('Database not connected.');
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Please sign in again.');
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('recipient_id', auth.user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      setItems((data ?? []) as NotificationRow[]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function markRead(row: NotificationRow) {
    if (!supabase || isRead(row)) return;
    let patch: Record<string, unknown> | null = null;
    if ('is_read' in row) patch = { is_read: true };
    else if ('read' in row) patch = { read: true };
    else if ('read_at' in row) patch = { read_at: new Date().toISOString() };
    if (!patch) return;
    const { error } = await supabase.from('notifications').update(patch).eq('id', row.id);
    if (!error) setItems((current) => current.map((item) => (item.id === row.id ? { ...item, ...patch } : item)));
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>EBN TECHNICIAN</Text>
        <Text style={styles.title}>Alerts</Text>
        <Text style={styles.subtitle}>New assignments, estimate approvals, and messages from customers.</Text>

        {loading ? <ActivityIndicator color="#1768E8" style={styles.loader} /> : null}
        {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}

        {!loading && !errorMessage && items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>You are all caught up</Text>
            <Text style={styles.emptyText}>New assignments and updates will appear here.</Text>
          </View>
        ) : null}

        {items.map((row) => {
          const read = isRead(row);
          const title = pickText(row, ['title', 'subject', 'type']) || 'Notification';
          const body = pickText(row, ['message', 'body', 'content', 'description']);
          return (
            <Pressable key={row.id} style={[styles.card, !read && styles.unread]} onPress={() => void markRead(row)}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle}>{title}</Text>
                {!read ? <View style={styles.dot} /> : null}
              </View>
              {body ? <Text style={styles.cardBody}>{body}</Text> : null}
              {row.created_at ? <Text style={styles.cardTime}>{new Date(row.created_at).toLocaleString()}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <TechnicianNav active="Alerts" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, padding: 20, paddingBottom: 24 },
  eyebrow: { color: '#1768E8', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 7 },
  title: { color: '#14284B', fontSize: 27, fontWeight: '800', marginTop: 4 },
  subtitle: { color: '#8491A5', fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 16 },
  loader: { marginVertical: 22 },
  error: { color: '#B42318', backgroundColor: '#FEE4E2', borderRadius: 12, padding: 12, fontSize: 12 },
  emptyCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 17, padding: 17 },
  emptyTitle: { color: '#14284B', fontSize: 15, fontWeight: '800' },
  emptyText: { color: '#8491A5', fontSize: 12, lineHeight: 18, marginTop: 5 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 15, padding: 14, marginBottom: 10 },
  unread: { borderColor: '#1768E8', backgroundColor: '#F0F6FF' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { flex: 1, color: '#14284B', fontSize: 14, fontWeight: '800' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#1768E8' },
  cardBody: { color: '#4A5A73', fontSize: 12, lineHeight: 18, marginTop: 6 },
  cardTime: { color: '#8491A5', fontSize: 10, marginTop: 8 },
});