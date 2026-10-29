import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';

WebBrowser.maybeCompleteAuthSession();

type UserRole = 'Client' | 'Technician';

function homeFor(role: string) {
  return String(role).toLowerCase() === 'technician' ? '/technician-home' : '/home';
}

// Reads ?query and #fragment values from a redirect URL without using new URL()
function readParams(url: string) {
  const params: Record<string, string> = {};
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.split('?')[1] ?? '';
  for (const part of [query, hash]) {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const [key, value = ''] = pair.split('=');
      params[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
    }
  }
  return params;
}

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
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(true);

  // Sends the signed-in user to the right home page based on the role stored in the database
  async function routeByProfile() {
    if (!supabase) return;
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) throw userError ?? new Error('Please sign in again.');

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userData.user.id)
      .single();
    if (profileError) throw profileError;

    const accountRole = String(profile.role);
    if (accountRole.toLowerCase() === 'admin') {
      router.replace('/home');
      return;
    }
    router.replace(homeFor(accountRole));
  }

  // Completes a Google sign-in from the URL Google/Supabase sent us back to
  async function finishFromUrl(url: string) {
    if (!supabase) return;
    const params = readParams(url);
    if (params.error_description || params.error) {
      throw new Error(params.error_description || params.error);
    }
    if (params.code) {
      const { error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (error) throw error;
    } else if (params.access_token && params.refresh_token) {
      const { error } = await supabase.auth.setSession({
        access_token: params.access_token,
        refresh_token: params.refresh_token,
      });
      if (error) throw error;
    } else {
      return;
    }
    await routeByProfile();
  }

  // Web only: when the browser comes back from Google, finish the sign-in
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const href = window.location.href;
    if (!/[?&#](code|access_token|error_description)=/.test(href)) return;
    setIsGoogleLoading(true);
    finishFromUrl(href)
      .catch((error) => {
        setMessageIsError(true);
        setAuthMessage(error instanceof Error ? error.message : 'Google sign-in failed.');
      })
      .finally(() => {
        setIsGoogleLoading(false);
        window.history.replaceState({}, '', window.location.pathname);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signInWithGoogle() {
    if (!supabase) {
      setMessageIsError(true);
      setAuthMessage('Database not connected. Check the Supabase settings in the EBN root .env file.');
      return;
    }
    setIsGoogleLoading(true);
    setAuthMessage('');
    try {
      if (Platform.OS === 'web') {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        });
        if (error) throw error;
        return; // the browser leaves for Google and comes back to this page
      }

      const redirectTo = Linking.createURL('auth-callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) throw error;

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') return;
      await finishFromUrl(result.url);
    } catch (error) {
      setMessageIsError(true);
      setAuthMessage(error instanceof Error ? error.message : 'Google sign-in failed.');
    } finally {
      setIsGoogleLoading(false);
    }
  }

  async function submitAuth() {
    if (!supabase) {
      setMessageIsError(true);
      setAuthMessage('Database not connected. Check the Supabase settings in the EBN root .env file.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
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
          email: cleanEmail,
          password,
          options: { data: { full_name: fullName.trim(), role } },
        });
        if (error) throw error;

        // If email confirmation is on in Supabase, there is no session yet
        if (!data.session) {
          setMessageIsError(false);
          setAuthMessage('Account created. Check your email to confirm it, then sign in.');
          setIsCreatingAccount(false);
          return;
        }
        router.replace(homeFor(role));
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();
        if (profileError) throw profileError;

        const accountRole = String(profile.role);

        if (accountRole.toLowerCase() === 'admin') {
          router.replace('/home');
          return;
        }
        if (accountRole.toLowerCase() !== String(role).toLowerCase()) {
          await supabase.auth.signOut();
          setMessageIsError(true);
          setAuthMessage(`This email is registered as a ${accountRole} account. Select ${accountRole} below.`);
          return;
        }
        router.replace(homeFor(accountRole));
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

    const safeEmail = String(email || '').trim();

    if (!safeEmail) {
      setMessageIsError(true);
      setAuthMessage('Enter your account email above, then tap Forgot password again.');
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(safeEmail.toLowerCase());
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
            <View style={styles.logoBar} />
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

            <Pressable
              accessibilityRole="button"
              style={styles.googleButton}
              onPress={() => { void signInWithGoogle(); }}
              disabled={isGoogleLoading}
            >
              {isGoogleLoading ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <>
                  <Text style={styles.googleG}>G</Text>
                  <Text style={styles.googleText}>Continue with Google</Text>
                </>
              )}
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
                  onPress={() => { setRole(item); setAuthMessage(''); }}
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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 26,
    paddingTop: 34,
    paddingBottom: 28,
  },
  logo: { alignItems: 'center', marginBottom: 40 },
  logoText: {
    color: colors.navy,
    fontSize: 42,
    fontFamily: fonts.bold,
    letterSpacing: 2,
  },
  logoCaption: {
    color: colors.navy,
    fontSize: 10,
    fontFamily: fonts.semibold,
    letterSpacing: 1.4,
    marginTop: -2,
  },
  logoBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accent,
    marginTop: 10,
  },
  heading: { marginBottom: 24 },
  title: { color: colors.ink, fontSize: 27, fontFamily: fonts.bold },
  subtitle: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular, marginTop: 5 },
  form: { gap: 15, paddingBottom: 24 },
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
  inputIcon: { color: colors.muted, width: 27, fontSize: 17 },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 14,
    fontFamily: fonts.regular,
    height: '100%',
  },
  showPassword: {
    color: colors.muted,
    fontSize: 12,
    fontFamily: fonts.medium,
    paddingLeft: 8,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 1,
  },
  remember: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  checkedBox: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: colors.white, fontSize: 12, fontFamily: fonts.bold },
  optionText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  link: { color: colors.primary, fontSize: 12, fontFamily: fonts.semibold },
  primaryButton: {
    alignSelf: 'stretch',
    zIndex: 1,
    height: 54,
    borderRadius: 15,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
    shadowColor: colors.primary,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  primaryButtonText: { color: colors.white, fontSize: 15, fontFamily: fonts.semibold },
  authMessage: {
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13,
    fontFamily: fonts.regular,
    lineHeight: 18,
  },
  authError: { color: colors.danger, backgroundColor: colors.dangerBg },
  authSuccess: { color: '#17603A', backgroundColor: '#E2F5E9' },
  arrow: { position: 'absolute', right: 20, color: colors.white, fontSize: 20 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { height: 1, backgroundColor: colors.border, flex: 1 },
  orText: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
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
  googleG: { color: '#4285F4', fontSize: 17, fontFamily: fonts.bold },
  googleText: { color: colors.ink, fontSize: 13, fontFamily: fonts.medium },
  createAccountRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 2 },
  roleSwitch: {
    height: 50,
    padding: 4,
    borderRadius: 16,
    backgroundColor: '#E9EEF6',
    flexDirection: 'row',
    marginTop: 5,
  },
  roleButton: { flex: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  activeRole: { backgroundColor: colors.navy },
  roleText: { color: colors.muted, fontSize: 13, fontFamily: fonts.semibold },
  activeRoleText: { color: colors.white },
});