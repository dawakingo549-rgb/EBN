import { useState } from 'react';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { startPreviewMode } from '@/lib/demo-mode';
import {
  KeyboardAvoidingView,
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from '@/components/native';

type UserRole = 'Client' | 'Technician';

export default function LoginScreen() {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>('Client');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(true);

  async function submitAuth() {
    if (!supabase) {
      setMessageIsError(true);
      setAuthMessage('Database not connected. Check the Supabase settings in the EBN root .env file, then restart Expo.');
      return;
    }
    if (!email.trim() || !password) {
      setMessageIsError(true);
      setAuthMessage('Enter your email address and password to continue.');
      return;
    }
    if (isCreatingAccount && !fullName.trim()) {
      setMessageIsError(true);
      setAuthMessage('Enter your name to create an account.');
      return;
    }

    setIsSubmitting(true);
    setAuthMessage('');
    try {
      if (isCreatingAccount) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: fullName.trim(), role } },
        });
        if (error) throw error;
        if (!data.session) {
          setMessageIsError(false);
          setAuthMessage('Account created. Check your email, confirm the address, then sign in here.');
          setIsCreatingAccount(false);
          return;
        }
        router.replace(role === 'Technician' ? '/technician-home' : '/home');
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw error;
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();
        if (profileError) throw new Error(`Could not read your account role: ${profileError.message}`);
        const accountRole = profile.role;
        if (accountRole === 'Admin') {
          router.replace('/home');
          return;
        }
        if (accountRole !== role) {
          await supabase.auth.signOut();
          setMessageIsError(true);
          setAuthMessage(`This email is registered as a ${String(accountRole).toLowerCase()} account. Select ${String(accountRole)} below.`);
          return;
        }
        router.replace(role === 'Technician' ? '/technician-home' : '/home');
      }
    } catch (error) {
      setMessageIsError(true);
      setAuthMessage(error instanceof Error ? error.message : 'Sign-in failed. Please check your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function sendPasswordReset() {
    if (!supabase) {
      setMessageIsError(true);
      setAuthMessage('Database not connected. Check the Supabase settings in the EBN root .env file.');
      return;
    }
    if (!email.trim()) {
      setMessageIsError(true);
      setAuthMessage('Enter your account email above, then tap Forgot password again.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
    setMessageIsError(Boolean(error));
    setAuthMessage(error?.message ?? 'If that email has an account, a password reset link has been sent.');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="always"
        >
          <View style={styles.logo}>
            <Text style={styles.logoText}>EBN</Text>
            <Text style={styles.logoCaption}>ELECTRONICS MAINTENANCE</Text>
          </View>

          <View style={styles.heading}>
            <Text style={styles.title}>{isCreatingAccount ? 'Create Account' : 'Welcome Back'}</Text>
            <Text style={styles.subtitle}>{isCreatingAccount ? 'Create your EBN account' : 'Sign in to your account'}</Text>
          </View>

          <View style={styles.form}>
            {isCreatingAccount ? (
              <View style={styles.inputWrap}>
                <Text style={styles.inputIcon}>◉</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  style={styles.input}
                  placeholder="Full name"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="words"
                  autoComplete="name"
                />
              </View>
            ) : null}
            <View style={styles.inputWrap}>
              <Text style={styles.inputIcon}>✉</Text>
              <TextInput
                value={email}
                onChangeText={(value) => { setEmail(value); setAuthMessage(''); }}
                style={styles.input}
                placeholder="Email address"
                placeholderTextColor={colors.muted}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputWrap}>
              <Text style={styles.inputIcon}>⌑</Text>
              <TextInput
                value={password}
                onChangeText={(value) => { setPassword(value); setAuthMessage(''); }}
                style={styles.input}
                placeholder="Password"
                placeholderTextColor={colors.muted}
                secureTextEntry={!showPassword}
              />
              <Pressable onPress={() => setShowPassword(!showPassword)}>
                <Text style={styles.showPassword}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.optionsRow}>
              <Pressable
                style={styles.remember}
                onPress={() => setRememberMe(!rememberMe)}
              >
                <View style={[styles.checkbox, rememberMe && styles.checkedBox]}>
                  {rememberMe && <Text style={styles.checkmark}>✓</Text>}
                </View>
                <Text style={styles.optionText}>Remember me</Text>
              </Pressable>

              <Pressable onPress={sendPasswordReset}>
                <Text style={styles.link}>Forgot password?</Text>
              </Pressable>
            </View>

            {authMessage ? (
              <Text accessibilityRole="alert" style={[styles.authMessage, messageIsError ? styles.authError : styles.authSuccess]}>
                {authMessage}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={() => { void submitAuth(); }}
              disabled={isSubmitting}
            >
              {isSubmitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>{isCreatingAccount ? 'Create Account' : 'Login'}</Text>}
              <Text style={styles.arrow}>→</Text>
            </Pressable>

            <View style={styles.orRow}>
              <View style={styles.divider} />
              <Text style={styles.orText}>or</Text>
              <View style={styles.divider} />
            </View>

            <Pressable style={styles.googleButton} onPress={() => { setMessageIsError(false); setAuthMessage('Google sign-in is not enabled yet. Use your email and password for now.'); }}>
              <Text style={styles.googleG}>G</Text>
              <Text style={styles.googleText}>Continue with Google</Text>
            </Pressable>

            <View style={styles.createAccountRow}>
              <Text style={styles.optionText}>{isCreatingAccount ? 'Already have an account? ' : 'Don’t have an account? '}</Text>
              <Pressable onPress={() => setIsCreatingAccount(!isCreatingAccount)}>
                <Text style={styles.link}>{isCreatingAccount ? 'Sign in' : 'Create an account'}</Text>
              </Pressable>
            </View>

            <View style={styles.roleSwitch}>
              {(['Client', 'Technician'] as UserRole[]).map((item) => (
                <Pressable
                  key={item}
                  style={[styles.roleButton, role === item && styles.activeRole]}
                  onPress={() => setRole(item)}
                >
                  <Text
                    style={[
                      styles.roleText,
                      role === item && styles.activeRoleText,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>

            {__DEV__ ? (
              <View style={styles.previewArea}>
                <Text style={styles.previewTitle}>Continue without signing in</Text>
                <Text style={styles.previewNote}>Preview only · Changes stay on this device and are not saved to Supabase.</Text>
                <View style={styles.previewButtons}>
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.previewButton, styles.clientPreviewButton]}
                    onPress={() => { startPreviewMode(); router.replace('/home'); }}
                  >
                    <Text style={styles.clientPreviewText}>Preview Client</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.previewButton, styles.technicianPreviewButton]}
                    onPress={() => { startPreviewMode(); router.replace('/technician-home'); }}
                  >
                    <Text style={styles.technicianPreviewText}>Preview Technician</Text>
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={[styles.previewButton, styles.previewAdminButton]}
                  onPress={() => { startPreviewMode(); router.replace('/admin-dispatch'); }}
                >
                  <Text style={styles.adminPreviewText}>Preview Admin Dashboard</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const colors = {
  background: '#F7F9FC',
  navy: '#071B3A',
  blue: '#1769E8',
  text: '#17243A',
  muted: '#8491A5',
  border: '#E2E8F0',
  white: '#FFFFFF',
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 26,
    paddingTop: 34,
    paddingBottom: 28,
  },
  logo: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoText: {
    color: colors.navy,
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 2,
  },
  logoCaption: {
    color: colors.navy,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginTop: -2,
  },
  heading: {
    marginBottom: 24,
  },
  title: {
    color: colors.text,
    fontSize: 27,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 5,
  },
  form: {
    gap: 15,
    paddingBottom: 24,
  },
  inputWrap: {
    height: 54,
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
  },
  inputIcon: {
    color: colors.muted,
    width: 27,
    fontSize: 17,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    height: '100%',
  },
  showPassword: {
    color: colors.muted,
    fontSize: 12,
    paddingLeft: 8,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 1,
  },
  remember: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkedBox: {
    backgroundColor: colors.blue,
    borderColor: colors.blue,
  },
  checkmark: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  optionText: {
    color: colors.muted,
    fontSize: 12,
  },
  link: {
    color: colors.blue,
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButton: {
    alignSelf: 'stretch',
    zIndex: 1,
    height: 54,
    borderRadius: 15,
    backgroundColor: colors.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
    shadowColor: colors.blue,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  authMessage: {
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13,
    lineHeight: 18,
  },
  authError: {
    color: '#A3261A',
    backgroundColor: '#FDE8E7',
  },
  authSuccess: {
    color: '#17603A',
    backgroundColor: '#E2F5E9',
  },
  arrow: {
    position: 'absolute',
    right: 20,
    color: colors.white,
    fontSize: 20,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    flex: 1,
  },
  orText: {
    color: colors.muted,
    fontSize: 12,
  },
  googleButton: {
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleG: {
    color: '#4285F4',
    fontSize: 17,
    fontWeight: '900',
  },
  googleText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  createAccountRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 2,
  },
  roleSwitch: {
    height: 50,
    padding: 4,
    borderRadius: 16,
    backgroundColor: '#E9EEF6',
    flexDirection: 'row',
    marginTop: 5,
  },
  roleButton: {
    flex: 1,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeRole: {
    backgroundColor: colors.navy,
  },
  roleText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
  },
  activeRoleText: {
    color: colors.white,
  },
  previewArea: {
    gap: 8,
    marginTop: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D8E4F4',
    backgroundColor: '#EEF4FC',
  },
  previewTitle: { color: colors.navy, fontSize: 13, fontWeight: '800' },
  previewNote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  previewButtons: { flexDirection: 'row', gap: 10, marginTop: 2 },
  previewButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 8 },
  clientPreviewButton: { backgroundColor: colors.blue },
  technicianPreviewButton: { backgroundColor: colors.navy },
  previewAdminButton: { minHeight: 40, borderWidth: 1, borderColor: colors.navy, backgroundColor: colors.white },
  adminPreviewText: { color: colors.navy, fontSize: 12, fontWeight: '800' },
  clientPreviewText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  technicianPreviewText: { color: colors.white, fontSize: 12, fontWeight: '800' },
});
