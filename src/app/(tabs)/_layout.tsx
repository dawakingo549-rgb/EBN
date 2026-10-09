import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef } from 'react';
import { Animated, type ColorValue } from 'react-native';
import { Text, View } from '@/components/native';
import { useAppSettings } from '@/lib/app-settings';

const tabSymbols = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  services: { ios: 'wrench.and.screwdriver', android: 'build', web: 'build' },
  requests: { ios: 'doc.text', android: 'assignment', web: 'assignment' },
  notifications: { ios: 'bell', android: 'notifications', web: 'notifications' },
  profile: { ios: 'person', android: 'person', web: 'person' },
};

function tabIcon(name: keyof typeof tabSymbols, label: string) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <AnimatedTabIcon name={name} label={label} color={color} focused={focused} />
  );
}

function AnimatedTabIcon({ name, label, color, focused }: { name: keyof typeof tabSymbols; label: string; color: ColorValue; focused: boolean }) {
  const scale = useRef(new Animated.Value(focused ? 1.04 : 0.94)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: focused ? 1.04 : 0.94,
      speed: 28,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
  }, [focused, scale]);

  return (
    <Animated.View style={[styles.iconSlot, { transform: [{ scale }] }]}>
      <View style={[styles.iconOrb, focused ? styles.activeOrb : styles.inactiveOrb]}>
        <SymbolView name={tabSymbols[name] as never} tintColor={color} size={20} />
      </View>
      {focused ? <Text numberOfLines={1} style={styles.activeLabel}>{label}</Text> : null}
    </Animated.View>
  );
}

export default function ClientTabsLayout() {
  const { t } = useAppSettings();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: '#8B98AA',
        tabBarShowLabel: false,
        tabBarItemStyle: {
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
        },
        tabBarStyle: {
          height: 76,
          marginHorizontal: 14,
          marginBottom: 8,
          paddingHorizontal: 5,
          paddingVertical: 5,
          borderRadius: 38,
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          borderColor: '#E2EAF5',
          borderWidth: 1,
          elevation: 10,
          shadowColor: '#14284B',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.14,
          shadowRadius: 12,
        },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t('Home'),
          tabBarAccessibilityLabel: t('Home'),
          tabBarIcon: tabIcon('home', t('Home')),
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: t('Services'),
          tabBarAccessibilityLabel: t('Services'),
          tabBarIcon: tabIcon('services', t('Services')),
        }}
      />
      <Tabs.Screen
        name="my-bookings"
        options={{
          title: t('My Requests'),
          tabBarAccessibilityLabel: t('My Requests'),
          tabBarIcon: tabIcon('requests', t('My Requests')),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: t('Notifications'),
          tabBarAccessibilityLabel: t('Notifications'),
          tabBarIcon: tabIcon('notifications', t('Notifications')),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('Profile'),
          tabBarAccessibilityLabel: t('Profile'),
          tabBarIcon: tabIcon('profile', t('Profile')),
        }}
      />
    </Tabs>
  );
}

const styles = {
  iconSlot: { minWidth: 48, height: 58, alignItems: 'center' as const, justifyContent: 'center' as const },
  iconOrb: { alignItems: 'center' as const, justifyContent: 'center' as const },
  activeOrb: { width: 58, height: 54, borderRadius: 27, backgroundColor: '#1769E8', gap: 2 },
  inactiveOrb: { width: 42, height: 42, borderRadius: 21 },
  activeLabel: { color: '#FFFFFF', fontSize: 8, lineHeight: 10, fontWeight: '800' as const, maxWidth: 54 },
};
