import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from '@/services/authContext';

type UserRole = 'Patient' | 'Doctor';

interface LoginErrors {
  email?: string;
  password?: string;
  form?: string;
}

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('Patient');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});

  const clearError = (field: keyof LoginErrors) => {
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
  };

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const nextErrors: LoginErrors = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!emailPattern.test(cleanEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!password.trim()) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must contain at least 8 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (submitting) return;
    setErrors({});
    setSubmitting(true);
    try {
      const apiRole = role.toLowerCase() as 'patient' | 'doctor';
      await login(cleanEmail, password, apiRole);
      router.replace('/(tabs)');
    } catch (err: any) {
      const msg = err?.message || 'Unable to connect to server.';
      setErrors({ form: msg });
      Alert.alert('Login Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>🏥</Text>
          <Text style={styles.appName}>Healthcare AI</Text>
          <Text style={styles.subtitle}>
            Your Personal Healthcare Assistant
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.heading}>Welcome Back!</Text>
          <Text style={styles.description}>
            Login to access your healthcare account.
          </Text>

          {errors.form && (
            <View style={styles.errorBanner}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
              <Text style={styles.errorBannerText}>{errors.form}</Text>
            </View>
          )}

          <Text style={styles.label}>Login As</Text>

          <View style={styles.roleContainer}>
            <Pressable
              style={[
                styles.roleButton,
                role === 'Patient' && styles.selectedRole,
              ]}
              onPress={() => {
                setRole('Patient');
                clearError('form');
              }}
            >
              <MaterialCommunityIcons
                name="account"
                size={21}
                color={role === 'Patient' ? '#FFFFFF' : '#1677C8'}
              />
              <Text
                style={[
                  styles.roleText,
                  role === 'Patient' && styles.selectedRoleText,
                ]}
              >
                Patient
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.roleButton,
                role === 'Doctor' && styles.selectedDoctorRole,
              ]}
              onPress={() => {
                setRole('Doctor');
                clearError('form');
              }}
            >
              <MaterialCommunityIcons
                name="doctor"
                size={21}
                color={role === 'Doctor' ? '#FFFFFF' : '#0F766E'}
              />
              <Text
                style={[
                  styles.roleText,
                  { color: role === 'Doctor' ? '#FFFFFF' : '#0F766E' },
                ]}
              >
                Doctor
              </Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Email Address</Text>

          <TextInput
            style={[styles.input, errors.email && styles.inputError]}
            placeholder="Enter your email"
            placeholderTextColor="#8A9AAA"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              clearError('email');
            }}
          />
          {errors.email && <Text style={styles.fieldError}>{errors.email}</Text>}

          <Text style={styles.label}>Password</Text>

          <View style={[styles.passwordContainer, errors.password && styles.inputError]}>
            <TextInput
              ref={passwordRef}
              style={styles.passwordInput}
              placeholder="Enter your password"
              placeholderTextColor="#8A9AAA"
              secureTextEntry={!showPassword}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                clearError('password');
              }}
            />

            <Pressable
              style={styles.eyeButton}
              onPress={() => setShowPassword(!showPassword)}
            >
              <MaterialCommunityIcons
                name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                size={23}
                color={role === 'Doctor' ? '#0F766E' : '#1677C8'}
              />
            </Pressable>
          </View>
          {errors.password && <Text style={styles.fieldError}>{errors.password}</Text>}

          <Pressable
            style={styles.forgotButton}
            onPress={() =>
              Alert.alert(
                'Forgot Password',
                'Password recovery will be added later.'
              )
            }
          >
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </Pressable>

          <Pressable
            style={[
              styles.loginButton,
              role === 'Doctor' && styles.doctorLoginButton,
              submitting && { opacity: 0.7 },
            ]}
            onPress={handleLogin}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.loginButtonText}>Login as {role}</Text>
            )}
          </Pressable>

          <View style={styles.registerContainer}>
            <Text style={styles.registerText}>Don&apos;t have an account? </Text>
            <Pressable onPress={() => router.push('/register')}>
              <Text style={styles.registerLink}>Register</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.footer}>
          Healthcare AI • Your Health Companion
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: '#F4F8FC',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 22,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logo: {
    fontSize: 52,
  },
  appName: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#1677C8',
    marginTop: 8,
  },
  subtitle: {
    fontSize: 13,
    color: '#718096',
    marginTop: 5,
  },
  form: {
    backgroundColor: '#FFFFFF',
    padding: 22,
    borderRadius: 18,
    elevation: 3,
  },
  heading: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#173B5E',
  },
  description: {
    fontSize: 13,
    color: '#718096',
    marginTop: 6,
    marginBottom: 20,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
    marginBottom: 16,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    color: '#B91C1C',
    fontWeight: '600',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#173B5E',
    marginBottom: 7,
  },
  roleContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  roleButton: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    backgroundColor: '#F8FAFC',
  },
  selectedRole: {
    backgroundColor: '#1677C8',
    borderColor: '#1677C8',
  },
  selectedDoctorRole: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  roleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1677C8',
  },
  selectedRoleText: {
    color: '#FFFFFF',
  },
  input: {
    height: 50,
    backgroundColor: '#F4F8FC',
    borderWidth: 1,
    borderColor: '#E1EAF2',
    borderRadius: 11,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#173B5E',
    marginBottom: 12,
  },
  inputError: {
    borderColor: '#DC2626',
    marginBottom: 4,
  },
  fieldError: {
    color: '#DC2626',
    fontSize: 11.5,
    marginBottom: 12,
  },
  passwordContainer: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F8FC',
    borderWidth: 1,
    borderColor: '#E1EAF2',
    borderRadius: 11,
    marginBottom: 12,
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#173B5E',
  },
  eyeButton: {
    paddingHorizontal: 14,
    height: '100%',
    justifyContent: 'center',
  },
  forgotButton: {
    alignSelf: 'flex-end',
    marginBottom: 20,
    marginTop: 4,
  },
  forgotText: {
    color: '#1677C8',
    fontSize: 13,
    fontWeight: '600',
  },
  loginButton: {
    backgroundColor: '#1677C8',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  doctorLoginButton: {
    backgroundColor: '#0F766E',
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  registerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 22,
  },
  registerText: {
    color: '#718096',
    fontSize: 13,
  },
  registerLink: {
    color: '#1677C8',
    fontSize: 13,
    fontWeight: 'bold',
  },
  footer: {
    textAlign: 'center',
    color: '#8A9AAA',
    fontSize: 12,
    marginTop: 24,
  },
});
