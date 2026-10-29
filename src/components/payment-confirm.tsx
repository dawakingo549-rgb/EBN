import { ActivityIndicator, Pressable, StyleSheet, Text, View } from '@/components/native';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';

const METHODS = ['Cash', 'Telebirr', 'CBE'] as const;
type Method = (typeof METHODS)[number];

type Props = { bookingId: string; amount?: number | null; onDone?: () => void };

// Shown to the assigned technician when a booking is "Repair Completed" and unpaid.
export function PaymentConfirm({ bookingId, amount, onDone }: Props) {
  const [method, setMethod] = useState<Method>('Cash');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (!supabase) { setError('Database not connected.'); return; }
    if (!sure) { setSure(true); return; }
    setBusy(true);
    setError('');
    const { error: rpcError } = await supabase.rpc('confirm_payment_received', {
      p_booking_id: bookingId,
      p_method: method,
    });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); setSure(false); return; }
    onDone?.();
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Payment</Text>
      <Text style={styles.hint}>
        {amount != null ? `Estimate: ${amount}. ` : ''}Confirm only after the customer has paid you.
      </Text>
      <View style={styles.row}>
        {METHODS.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="button"
            accessibilityState={{ selected: method === item }}
            style={[styles.chip, method === item && styles.chipOn]}
            onPress={() => { setMethod(item); setSure(false); }}
          >
            <Text style={[styles.chipText, method === item && styles.chipTextOn]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.button} onPress={() => void confirm()} disabled={busy}>
        {busy
          ? <ActivityIndicator color="#FFFFFF" />
          : <Text style={styles.buttonText}>{sure ? `Tap again: ${method} received` : 'Confirm payment received'}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderTopWidth: 1, borderTopColor: '#E9EEF5', marginTop: 14, paddingTop: 14 },
  title: { color: '#14284B', fontSize: 14, fontWeight: '800' },
  hint: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 5 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  chip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#E9EFF7' },
  chipOn: { backgroundColor: '#081B3B' },
  chipText: { color: '#64748B', fontSize: 11, fontWeight: '700' },
  chipTextOn: { color: '#FFFFFF' },
  error: { color: '#B42318', backgroundColor: '#FEE4E2', borderRadius: 10, padding: 10, fontSize: 12, marginTop: 10 },
  button: { minHeight: 44, borderRadius: 12, backgroundColor: '#1768E8', alignItems: 'center', justifyContent: 'center', marginTop: 12, paddingHorizontal: 10 },
  buttonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', textAlign: 'center' },
});