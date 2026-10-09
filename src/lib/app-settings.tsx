import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { isPreviewMode } from '@/lib/demo-mode';
import { supabase } from '@/lib/supabase';
import { translate, type AppLanguage } from '@/lib/translations';

const STORAGE_KEY = 'ebn.app-settings.v1';

export type AppSettings = {
  language: AppLanguage;
  fullName: string;
  email: string;
  phone: string;
  addresses: string[];
  paymentMethod: 'Telebirr' | 'CBE' | 'Cash on Delivery';
  notificationsEnabled: boolean;
  emailUpdatesEnabled: boolean;
};

const defaults: AppSettings = {
  language: 'en', fullName: '', email: '', phone: '', addresses: [],
  paymentMethod: 'Cash on Delivery', notificationsEnabled: true, emailUpdatesEnabled: true,
};

type SettingsContextValue = {
  settings: AppSettings;
  isReady: boolean;
  isSignedIn: boolean;
  syncMessage: string;
  t: (value: string) => string;
  saveSettings: (patch: Partial<AppSettings>) => Promise<void>;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

function parseStoredSettings(raw: string | null): AppSettings {
  if (!raw) return defaults;
  try {
    const parsed: Partial<AppSettings> = JSON.parse(raw);
    return { ...defaults, ...parsed, addresses: Array.isArray(parsed.addresses) ? parsed.addresses.filter((item): item is string => typeof item === 'string') : [] };
  } catch {
    return defaults;
  }
}

export function AppSettingsProvider({ children }: PropsWithChildren) {
  const [settings, setSettings] = useState<AppSettings>(defaults);
  const [isReady, setIsReady] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  const loadAccountSettings = useCallback(async () => {
    if (!supabase || isPreviewMode()) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setIsSignedIn(false); return; }
    setIsSignedIn(true);
    const { data, error } = await supabase.from('profiles').select('full_name, phone, addresses, payment_method, language, notifications_enabled, email_updates_enabled').eq('id', user.id).maybeSingle();
    if (error) {
      setSyncMessage('Your preferences are saved on this device. Run the profile settings SQL update to sync them to your account.');
      return;
    }
    if (data) {
      const accountSettings: Partial<AppSettings> = {
        fullName: data.full_name ?? '', email: user.email ?? '', phone: data.phone ?? '',
        addresses: Array.isArray(data.addresses) ? data.addresses.filter((item): item is string => typeof item === 'string') : [],
        paymentMethod: data.payment_method ?? 'Cash on Delivery', language: data.language ?? 'en',
        notificationsEnabled: data.notifications_enabled ?? true, emailUpdatesEnabled: data.email_updates_enabled ?? true,
      };
      const merged = { ...defaults, ...accountSettings } as AppSettings;
      setSettings(merged);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      setSyncMessage('Settings are synced with your account.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      const stored = parseStoredSettings(await AsyncStorage.getItem(STORAGE_KEY));
      if (!active) return;
      setSettings(stored);
      if (supabase && !isPreviewMode()) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          setIsSignedIn(true);
          setSettings((current) => ({ ...current, email: user.email ?? current.email }));
          await loadAccountSettings();
        }
      }
      if (active) setIsReady(true);
    }
    void boot();
    const authListener = supabase?.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(Boolean(session?.user));
      if (session?.user) void loadAccountSettings();
    });
    return () => { active = false; authListener?.data.subscription.unsubscribe(); };
  }, [loadAccountSettings]);

  const saveSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    if (!supabase || isPreviewMode()) {
      setSyncMessage('Saved on this device. Sign in to sync settings across devices.');
      return;
    }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setIsSignedIn(false);
      setSyncMessage('Saved on this device. Sign in to sync settings across devices.');
      return;
    }
    setIsSignedIn(true);
    const { error } = await supabase.from('profiles').update({
      full_name: next.fullName, phone: next.phone, addresses: next.addresses,
      payment_method: next.paymentMethod, language: next.language,
      notifications_enabled: next.notificationsEnabled, email_updates_enabled: next.emailUpdatesEnabled,
    }).eq('id', user.id);
    setSyncMessage(error
      ? 'Saved on this device, but account sync failed. Apply the profile settings SQL update in Supabase.'
      : 'Settings saved and synced with your account.');
  }, [settings]);

  const t = useCallback((value: string) => translate(value, settings.language), [settings.language]);
  const value = useMemo(() => ({ settings, isReady, isSignedIn, syncMessage, t, saveSettings }), [settings, isReady, isSignedIn, syncMessage, t, saveSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useAppSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useAppSettings must be used inside AppSettingsProvider.');
  return context;
}
