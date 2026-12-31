
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useAuth } from '@/services/authContext';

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

type UserRole = 'Patient' | 'Doctor';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('Patient');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password.trim()) {
      Alert.alert('Required', 'Please enter email and password.');
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(cleanEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }

    if (password.length < 8) {
      Alert.alert(
        'Invalid Password',
        'Password must contain at least 8 characters.'
      );
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    try {
      const apiRole = role.toLowerCase() as 'patient' | 'doctor';
      const res = await login(cleanEmail, password, apiRole);
      Alert.alert('Login Successful', `Welcome, ${res.user.name} (${res.user.role})!`);
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Login Failed', err?.message || 'Unable to connect to server.');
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

          <Text style={styles.label}>Login As</Text>

          <View style={styles.roleContainer}>
            <Pressable
              style={[
                styles.roleButton,
                role === 'Patient' && styles.selectedRole,
              ]}
              onPress={() => setRole('Patient')}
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
                role === 'Doctor' && styles.selectedRole,
              ]}
              onPress={() => setRole('Doctor')}
            >
              <MaterialCommunityIcons
                name="doctor"
                size={21}
                color={role === 'Doctor' ? '#FFFFFF' : '#1677C8'}
              />
              <Text
                style={[
                  styles.roleText,
                  role === 'Doctor' && styles.selectedRoleText,
                ]}
              >
                Doctor
              </Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Email Address</Text>

          <TextInput
            style={styles.input}
            placeholder="Enter your email"
            placeholderTextColor="#8A9AAA"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
          />

          <Text style={styles.label}>Password</Text>

          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Enter your password"
              placeholderTextColor="#8A9AAA"
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
            />

            <Pressable
              style={styles.eyeButton}
              onPress={() => setShowPassword(!showPassword)}
            >
              <MaterialCommunityIcons
                name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                size={23}
                color="#1677C8"
              />
            </Pressable>
          </View>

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
            style={[styles.loginButton, submitting && { opacity: 0.7 }]}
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
    marginBottom: 35,
  },

  logo: {
    fontSize: 55,
  },

  appName: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#1677C8',
    marginTop: 10,
  },

  subtitle: {
    fontSize: 13,
    color: '#718096',
    marginTop: 6,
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
    marginTop: 7,
    marginBottom: 25,
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#173B5E',
    marginBottom: 8,
  },

  roleContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },

  roleButton: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#1677C8',
    borderRadius: 11,
    backgroundColor: '#F4F8FC',
  },

  selectedRole: {
    backgroundColor: '#1677C8',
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
    marginBottom: 19,
  },

  passwordContainer: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F8FC',
    borderWidth: 1,
    borderColor: '#E1EAF2',
    borderRadius: 11,
    marginBottom: 19,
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
    marginBottom: 22,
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

  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },

  registerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 23,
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
    marginTop: 25,
  },
});
