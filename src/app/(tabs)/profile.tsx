import { useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { Alert, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from '@/components/native';
import { isPreviewMode, stopPreviewMode } from '@/lib/demo-mode';
import { useAppSettings } from '@/lib/app-settings';
import { supabase } from '@/lib/supabase';
import type { AppLanguage } from '@/lib/translations';

type PanelId = 'settings' | 'information' | 'addresses' | 'payments' | 'language' | 'support' | 'about';
const profileItems: { id: PanelId; icon: string; label: string; detail: string }[] = [
  { id: 'information', icon: '♙', label: 'My Information', detail: 'Name, email and phone' },
  { id: 'addresses', icon: '⌖', label: 'My Addresses', detail: 'Manage service locations' },
  { id: 'payments', icon: '▣', label: 'Payment Methods', detail: 'Manage payment options' },
  { id: 'language', icon: '文', label: 'Language', detail: 'English' },
  { id: 'support', icon: '?', label: 'Help & Support', detail: 'Get assistance' },
  { id: 'about', icon: 'ⓘ', label: 'About EBN', detail: 'Electronics Maintenance' },
];
const menuSections: { title: string; items: PanelId[] }[] = [
  { title: 'ACCOUNT', items: ['information', 'addresses'] },
  { title: 'PREFERENCES', items: ['payments', 'language'] },
  { title: 'SUPPORT', items: ['support', 'about'] },
];
const languageOptions: { code: AppLanguage; label: string }[] = [
  { code: 'en', label: 'English' }, { code: 'am', label: 'Amharic' }, { code: 'om', label: 'Afaan Oromo' },
];
const paymentOptions: AppSettingsPayment[] = ['Telebirr', 'CBE', 'Cash on Delivery'];
type AppSettingsPayment = 'Telebirr' | 'CBE' | 'Cash on Delivery';

export default function ProfileScreen() {
  const router = useRouter();
  const { settings, isSignedIn, syncMessage, t, saveSettings } = useAppSettings();
  const [activePanel, setActivePanel] = useState<PanelId | null>(null);
  const [newName, setNewName] = useState(settings.fullName);
  const [newPhone, setNewPhone] = useState(settings.phone);
  const [newAddress, setNewAddress] = useState('');
  const [message, setMessage] = useState('');
  const displayName = settings.fullName || (isPreviewMode() ? 'Preview User' : 'EBN Customer');
  const email = settings.email || (isSignedIn ? '' : 'Sign in to sync your profile');

  function openPanel(panel: PanelId) {
    setMessage('');
    if (panel === 'information') { setNewName(settings.fullName); setNewPhone(settings.phone); }
    setActivePanel((current) => current === panel ? null : panel);
  }

  async function saveProfile() {
    if (!newName.trim()) { setMessage(t('Please enter your name.')); return; }
    try {
      await saveSettings({ fullName: newName.trim(), phone: newPhone.trim() });
      setMessage(t('Profile information saved.'));
    } catch (error) { setMessage(error instanceof Error ? error.message : t('Could not save your profile.')); }
  }

  async function addAddress() {
    const value = newAddress.trim();
    if (!value) { setMessage(t('Enter an address first.')); return; }
    if (settings.addresses.some((item) => item.toLowerCase() === value.toLowerCase())) { setMessage(t('That address is already saved.')); return; }
    try {
      await saveSettings({ addresses: [...settings.addresses, value] });
      setNewAddress(''); setMessage(t('Address saved. The first address is your default.'));
    } catch (error) { setMessage(error instanceof Error ? error.message : t('Could not save your address.')); }
  }

  async function choosePayment(paymentMethod: AppSettingsPayment) {
    try { await saveSettings({ paymentMethod }); setMessage(t('Payment preference saved.')); }
    catch (error) { setMessage(error instanceof Error ? error.message : t('Could not save payment preference.')); }
  }

  async function chooseLanguage(language: AppLanguage) {
    try { await saveSettings({ language }); setMessage('Language preference saved.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : t('Could not save language preference.')); }
  }

  async function togglePreference(key: 'notificationsEnabled' | 'emailUpdatesEnabled') {
    try { await saveSettings({ [key]: !settings[key] }); }
    catch (error) { setMessage(error instanceof Error ? error.message : t('Could not save this preference.')); }
  }

  async function logOut() {
    if (isPreviewMode()) stopPreviewMode();
    else if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) { Alert.alert(t('Could not sign out'), error.message); return; }
    }
    router.replace('/' as Href);
  }

  const panelTitle = activePanel === 'settings' ? 'Settings' : profileItems.find((item) => item.id === activePanel)?.label ?? 'Settings';

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.titleRow}>
          <View><Text style={styles.eyebrow}>{t('ELECTRONICS MAINTENANCE')}</Text><Text style={styles.title}>{t('Profile')}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Open settings')} accessibilityState={{ expanded: activePanel === 'settings' }} style={styles.settingsButton} onPress={() => openPanel('settings')}>
            <Text style={styles.settings}>⚙</Text>
          </Pressable>
        </View>
        <View style={styles.personCard}>
          <View style={styles.personCardTop}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initials(displayName)}</Text></View>
            <View style={styles.personInfo}>
              <Text style={styles.name}>{displayName}</Text>
              <View style={styles.accountBadge}><Text style={styles.accountBadgeText}>{t('Customer account')}</Text></View>
            </View>
          </View>
          <View style={styles.personDivider} />
          <Text style={styles.email}>{email}</Text>
          {settings.phone ? <Text style={styles.phone}>{settings.phone}</Text> : null}
          <Pressable style={styles.editProfileButton} onPress={() => openPanel('information')} accessibilityRole="button">
            <Text style={styles.editProfileText}>{t('Edit profile')}</Text>
          </Pressable>
        </View>

        {activePanel ? <View style={styles.panel}>
          <View style={styles.panelHeader}><View><Text style={styles.panelEyebrow}>{t('PROFILE SETTINGS')}</Text><Text style={styles.panelTitle}>{t(panelTitle)}</Text></View><Pressable accessibilityRole="button" onPress={() => setActivePanel(null)} style={styles.closeButton}><Text style={styles.closePanel}>×</Text></Pressable></View>
          {activePanel === 'settings' ? <>
            <Text style={styles.panelHint}>{t('Choose how EBN keeps you updated.')}</Text>
            <PreferenceRow label={t('Service notifications')} detail={t('In-app repair and booking updates')} value={settings.notificationsEnabled} onPress={() => void togglePreference('notificationsEnabled')} />
            <PreferenceRow label={t('Email updates')} detail={t('Preference saved; email delivery is not configured yet')} value={settings.emailUpdatesEnabled} onPress={() => void togglePreference('emailUpdatesEnabled')} />
            <View style={styles.settingsLinks}>
              <SettingsLinkRow label={t('Language')} detail={t(languageOptions.find((option) => option.code === settings.language)?.label ?? 'English')} onPress={() => openPanel('language')} />
              <SettingsLinkRow label={t('Payment Methods')} detail={t(settings.paymentMethod)} onPress={() => openPanel('payments')} />
              <SettingsLinkRow label={t('Help & Support')} detail={t('Get assistance')} onPress={() => openPanel('support')} last />
            </View>
          </> : null}
          {activePanel === 'information' ? <>
            <Field label="Full name" value={newName} onChangeText={setNewName} placeholder="Your name" />
            <Text style={styles.fieldLabel}>Email address</Text><View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{email}</Text></View>
            <Text style={styles.previewOnly}>Email is managed by your sign-in account. Email change is unavailable until email confirmation settings are configured.</Text>
            <Field label="Phone number" value={newPhone} onChangeText={setNewPhone} placeholder="+251..." keyboardType="phone-pad" />
            <PrimaryAction label="Save information" onPress={() => void saveProfile()} />
          </> : null}
          {activePanel === 'addresses' ? <>
            <Text style={styles.panelHint}>Saved service locations are available to select when scheduling a repair.</Text>
            {settings.addresses.map((address, index) => <View key={`${address}-${index}`} style={styles.savedAddress}><Text style={styles.savedAddressText}>{address}</Text><View style={styles.addressActions}>{index === 0 ? <Text style={styles.defaultTag}>Default</Text> : <Pressable accessibilityRole="button" onPress={() => void saveSettings({ addresses: [address, ...settings.addresses.filter((_, itemIndex) => itemIndex !== index)] })}><Text style={styles.makeDefault}>Make default</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel={`${t('Remove')} ${address}`} onPress={() => void saveSettings({ addresses: settings.addresses.filter((_, itemIndex) => itemIndex !== index) })}><Text style={styles.removeAddress}>×</Text></Pressable></View></View>)}
            {settings.addresses.length === 0 ? <Text style={styles.panelHint}>No saved addresses yet.</Text> : null}
            <Field label="Add another address" value={newAddress} onChangeText={setNewAddress} placeholder="Area, city" />
            <PrimaryAction label="Add address" onPress={() => void addAddress()} />
          </> : null}
          {activePanel === 'payments' ? <>
            <Text style={styles.panelHint}>Your selection will appear on booking review and be saved with each new request.</Text>
            {paymentOptions.map((method) => <ChoiceRow key={method} label={method} selected={settings.paymentMethod === method} onPress={() => void choosePayment(method)} />)}
          </> : null}
          {activePanel === 'language' ? <>
            <Text style={styles.panelHint}>Choose a language. The app screen labels and common messages change immediately.</Text>
            {languageOptions.map((option) => <ChoiceRow key={option.code} label={option.label} selected={settings.language === option.code} onPress={() => void chooseLanguage(option.code)} />)}
          </> : null}
          {activePanel === 'support' ? <><Text style={styles.panelHint}>Need help with a repair request? Contact details will be added before launch.</Text></> : null}
          {activePanel === 'about' ? <><Text style={styles.aboutLogo}>EBN</Text><Text style={styles.aboutCaption}>ELECTRONICS MAINTENANCE</Text><Text style={styles.panelHint}>Professional electronics repair requests, technician updates, and service tracking in one place.</Text><Text style={styles.previewOnly}>Version 1.0</Text></> : null}
          {message ? <Text accessibilityLiveRegion="polite" style={styles.saveMessage}>{message}</Text> : null}
          {syncMessage ? <Text style={styles.syncMessage}>{t(syncMessage)}</Text> : null}
          {!isSignedIn && activePanel !== 'about' && activePanel !== 'support' ? <Text style={styles.previewOnly}>Settings are saved on this device. Sign in and apply the Supabase SQL update to sync them between devices.</Text> : null}
        </View> : null}

        {menuSections.map((section) => <View key={section.title} style={styles.menuSection}>
          <Text style={styles.menuSectionTitle}>{t(section.title)}</Text>
          <View style={styles.menu}>{section.items.map((itemId, index) => {
            const item = profileItems.find((profileItem) => profileItem.id === itemId)!;
            const detail = item.id === 'language' ? languageOptions.find((option) => option.code === settings.language)?.label ?? 'English'
              : item.id === 'addresses' ? `${settings.addresses.length} saved`
                : item.id === 'payments' ? settings.paymentMethod : item.detail;
            const selected = activePanel === item.id;
            return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ expanded: selected }} style={[styles.menuRow, index === section.items.length - 1 && styles.lastMenuRow]} onPress={() => openPanel(item.id)}>
              <View style={styles.menuIconBox}><Text style={styles.menuIcon}>{item.icon}</Text></View><View style={styles.menuText}><Text style={styles.menuLabel}>{t(item.label)}</Text><Text style={styles.menuDetail}>{t(detail)}</Text></View><Text style={styles.chevron}>{selected ? '⌄' : '›'}</Text>
            </Pressable>;
          })}</View>
        </View>)}
        <Pressable style={styles.logout} onPress={() => void logOut()}><Text style={styles.logoutText}>{isPreviewMode() ? 'Exit Preview' : 'Log Out'}</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function initials(name: string) { return name.trim().split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase() || 'EB'; }
function Field({ label, value, onChangeText, placeholder, keyboardType = 'default' }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'email-address' | 'phone-pad' }) {
  return <View style={styles.fieldWrap}><Text style={styles.fieldLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#8491A5" keyboardType={keyboardType} autoCapitalize={keyboardType === 'email-address' ? 'none' : 'words'} style={styles.input} /></View>;
}
function PreferenceRow({ label, detail, value, onPress }: { label: string; detail: string; value: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} style={styles.preferenceRow} onPress={onPress}><View style={styles.preferenceCopy}><Text style={styles.preferenceLabel}>{label}</Text><Text style={styles.preferenceDetail}>{detail}</Text></View><View style={[styles.toggle, value && styles.toggleOn]}><View style={[styles.toggleKnob, value && styles.toggleKnobOn]} /></View></Pressable>;
}
function SettingsLinkRow({ label, detail, onPress, last = false }: { label: string; detail: string; onPress: () => void; last?: boolean }) {
  return <Pressable accessibilityRole="button" style={[styles.settingsLinkRow, last && styles.lastSettingsLinkRow]} onPress={onPress}><View style={styles.settingsLinkCopy}><Text style={styles.preferenceLabel}>{label}</Text><Text style={styles.preferenceDetail}>{detail}</Text></View><Text style={styles.chevron}>›</Text></Pressable>;
}
function ChoiceRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} style={styles.choiceRow} onPress={onPress}><View style={[styles.radio, selected && styles.radioSelected]} /><Text style={styles.choiceText}>{label}</Text>{selected ? <Text style={styles.selectedMark}>✓</Text> : null}</Pressable>;
}
function PrimaryAction({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable accessibilityRole="button" style={styles.primaryAction} onPress={onPress}><Text style={styles.primaryActionText}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' }, content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }, eyebrow: { color: '#8491A5', fontSize: 9, fontWeight: '800', letterSpacing: 1.5, marginBottom: 4 }, title: { color: '#14284B', fontSize: 29, fontWeight: '800', letterSpacing: -0.5 }, settingsButton: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, alignItems: 'center', justifyContent: 'center', shadowColor: '#14284B', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 }, settings: { color: '#1768E8', fontSize: 22 },
  personCard: { backgroundColor: '#FFFFFF', borderColor: '#E4EBF4', borderWidth: 1, borderRadius: 24, padding: 18, marginBottom: 24, shadowColor: '#14284B', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.04, shadowRadius: 12, elevation: 1 }, personCardTop: { flexDirection: 'row', alignItems: 'center' }, avatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#E8F0FF', borderWidth: 3, borderColor: '#F4F7FC', alignItems: 'center', justifyContent: 'center', marginRight: 14 }, avatarText: { color: '#1768E8', fontSize: 21, fontWeight: '800' }, personInfo: { flex: 1 }, name: { color: '#14284B', fontSize: 18, fontWeight: '800' }, accountBadge: { alignSelf: 'flex-start', backgroundColor: '#EDF4FF', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, marginTop: 6 }, accountBadgeText: { color: '#1768E8', fontSize: 9, fontWeight: '800', letterSpacing: 0.4 }, personDivider: { height: 1, backgroundColor: '#EEF2F7', marginVertical: 13 }, email: { color: '#64748B', fontSize: 12 }, phone: { color: '#8491A5', fontSize: 12, marginTop: 5 }, editProfileButton: { minHeight: 39, borderRadius: 12, borderWidth: 1, borderColor: '#D6E5FF', backgroundColor: '#F7FAFF', alignItems: 'center', justifyContent: 'center', marginTop: 15 }, editProfileText: { color: '#1768E8', fontSize: 12, fontWeight: '800' },
  menuSection: { marginBottom: 20 }, menuSectionTitle: { color: '#8491A5', fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginLeft: 4, marginBottom: 9 }, menu: { backgroundColor: '#FFFFFF', borderColor: '#E4EBF4', borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, shadowColor: '#14284B', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.035, shadowRadius: 8, elevation: 1 }, menuRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF1F6' }, lastMenuRow: { borderBottomWidth: 0 }, menuIconBox: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#F0F5FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 }, menuIcon: { color: '#1768E8', fontSize: 19, textAlign: 'center' }, menuText: { flex: 1 }, menuLabel: { color: '#14284B', fontSize: 14, fontWeight: '700' }, menuDetail: { color: '#8491A5', fontSize: 11, marginTop: 4 }, chevron: { color: '#9AA8BB', fontSize: 25, paddingHorizontal: 3 }, logout: { minHeight: 50, borderRadius: 15, backgroundColor: '#FFF7F7', borderColor: '#F4D9D9', borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 2 }, logoutText: { color: '#C24141', fontWeight: '700', fontSize: 14 },
  panel: { backgroundColor: '#FFFFFF', borderColor: '#DDE7F3', borderWidth: 1, borderRadius: 22, padding: 17, marginBottom: 20, shadowColor: '#14284B', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 2 }, panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 }, panelEyebrow: { color: '#8491A5', fontSize: 9, fontWeight: '800', letterSpacing: 1.2, marginBottom: 3 }, panelTitle: { color: '#14284B', fontSize: 19, fontWeight: '800' }, closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F2F6FC', alignItems: 'center', justifyContent: 'center' }, closePanel: { color: '#64748B', fontSize: 23, lineHeight: 25 }, panelHint: { color: '#64748B', fontSize: 13, lineHeight: 19, marginBottom: 12 }, previewOnly: { color: '#8491A5', fontSize: 11, lineHeight: 16, marginTop: 12 }, syncMessage: { color: '#17603A', backgroundColor: '#E2F5E9', borderRadius: 10, padding: 10, fontSize: 12, lineHeight: 17, marginTop: 12 },
  preferenceRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF1F6' }, preferenceCopy: { flex: 1, paddingRight: 12 }, preferenceLabel: { color: '#14284B', fontSize: 13, fontWeight: '700' }, preferenceDetail: { color: '#8491A5', fontSize: 11, marginTop: 4 }, toggle: { width: 44, height: 26, borderRadius: 14, backgroundColor: '#CBD5E1', padding: 3, justifyContent: 'center' }, toggleOn: { backgroundColor: '#1768E8', alignItems: 'flex-end' }, toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' }, toggleKnobOn: { alignSelf: 'flex-end' }, settingsLinks: { borderTopWidth: 1, borderTopColor: '#EEF1F6', marginTop: 4 }, settingsLinkRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF1F6' }, settingsLinkCopy: { flex: 1 }, lastSettingsLinkRow: { borderBottomWidth: 0 },
  fieldWrap: { marginTop: 10 }, fieldLabel: { color: '#344563', fontSize: 12, fontWeight: '700', marginBottom: 6 }, input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: '#E0E8F2', backgroundColor: '#FAFCFF', color: '#14284B', paddingHorizontal: 13, fontSize: 14 }, readOnlyField: { minHeight: 46, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#E0E8F2', backgroundColor: '#F5F8FC', paddingHorizontal: 13 }, readOnlyText: { color: '#8491A5', fontSize: 14 }, primaryAction: { minHeight: 46, borderRadius: 13, backgroundColor: '#1768E8', alignItems: 'center', justifyContent: 'center', marginTop: 14 }, primaryActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  savedAddress: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F5F8FC', borderRadius: 12, paddingHorizontal: 12, marginTop: 7 }, savedAddressText: { color: '#14284B', fontSize: 13, fontWeight: '600', flex: 1 }, addressActions: { flexDirection: 'row', alignItems: 'center', gap: 8 }, defaultTag: { color: '#1768E8', fontSize: 11, fontWeight: '700' }, makeDefault: { color: '#1768E8', fontSize: 10, fontWeight: '700' }, removeAddress: { fontSize: 22, color: '#D94B4B', paddingHorizontal: 5 },
  choiceRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF1F6', gap: 10 }, radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#A5B2C4', alignItems: 'center', justifyContent: 'center' }, radioSelected: { borderWidth: 5, borderColor: '#1768E8' }, choiceText: { flex: 1, color: '#344563', fontSize: 13 }, selectedMark: { color: '#1768E8', fontSize: 15, fontWeight: '800' }, aboutLogo: { color: '#071B3A', fontSize: 34, fontWeight: '900', letterSpacing: 2, textAlign: 'center', marginTop: 4 }, aboutCaption: { color: '#071B3A', fontSize: 9, fontWeight: '800', letterSpacing: 1.5, textAlign: 'center', marginBottom: 16 }, saveMessage: { color: '#17603A', backgroundColor: '#E2F5E9', borderRadius: 10, padding: 10, fontSize: 12, lineHeight: 17, marginTop: 12 },
});
