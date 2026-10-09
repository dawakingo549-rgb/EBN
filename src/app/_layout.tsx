import { Stack } from 'expo-router';
import { AppSettingsProvider } from '@/lib/app-settings';

export default function RootLayout() {
  return (
    <AppSettingsProvider>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="service-details" />
      <Stack.Screen name="request-service" />
      <Stack.Screen name="schedule" />
      <Stack.Screen name="booking-review" />
      <Stack.Screen name="repair-tracking" />
      <Stack.Screen name="technician" />
      <Stack.Screen name="technician-home" />
      <Stack.Screen name="technician-profile" />
      <Stack.Screen name="admin-dispatch" />
    </Stack>
    </AppSettingsProvider>
  );
}
