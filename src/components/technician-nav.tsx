import { Pressable, StyleSheet, Text, View } from '@/components/native';
import { useRouter, type Href } from 'expo-router';

const tabs = [
  { label: 'Home', icon: '⌂', route: '/technician-home' },
  { label: 'Requests', icon: '▤', route: '/technician' },
  { label: 'Alerts', icon: '♧', route: '/technician-notifications' },
  { label: 'Profile', icon: '♙', route: '/technician-profile' },
] as const;

export function TechnicianNav({ active }: { active: (typeof tabs)[number]['label'] }) {
  const router = useRouter();
  return (
    <View style={styles.bar}>
      {tabs.map((tab) => {
        const selected = tab.label === active;
        return (
          <Pressable key={tab.label} accessibilityRole="button" accessibilityState={{ selected }} style={styles.item} onPress={() => router.replace(tab.route as Href)}>
            <Text style={[styles.icon, selected && styles.selected]}>{tab.icon}</Text>
            <Text style={[styles.label, selected && styles.selected]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 66, flexDirection: 'row', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E0E8F2', paddingHorizontal: 8, paddingTop: 7, paddingBottom: 5 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  icon: { color: '#8491A5', fontSize: 21, fontWeight: '700' },
  label: { color: '#8491A5', fontSize: 10, fontWeight: '600' },
  selected: { color: '#1768E8' },
});
