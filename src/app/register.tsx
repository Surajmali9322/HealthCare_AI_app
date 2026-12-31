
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

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'Patient' | 'Doctor'>('Patient');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.replace(/\D/g, '');

    if (
      !cleanName ||
      !cleanEmail ||
      !cleanMobile ||
      !password.trim() ||
      !confirmPassword.trim()
    ) {
      Alert.alert('Required', 'Please fill in all fields.');
      return;
    }

    const namePattern = /^[\p{L}][\p{L}\s'-]*$/u;

    if (!namePattern.test(cleanName)) {
      Alert.alert('Invalid Name', 'Please enter a valid full name.');
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(cleanEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }

    const mobilePattern = /^[6-9]\d{9}$/;

    if (!mobilePattern.test(cleanMobile)) {
      Alert.alert(
        'Invalid Mobile Number',
        'Please enter a valid 10-digit Indian mobile number.'
      );
      return;
    }

    if (password.length < 8) {
      Alert.alert(
        'Weak Password',
        'Password must contain at least 8 characters.'
      );
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Password Error', 'Passwords do not match.');
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    try {
      const apiRole = role.toLowerCase() as 'patient' | 'doctor';
      const res = await register({
        name: cleanName,
        email: cleanEmail,
        mobile: cleanMobile,
        password,
        role: apiRole,
      });
      Alert.alert(
        'Account Created',
        `Welcome ${res.user.name}! Your ${res.user.role} account is ready.`
      );
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Registration Failed', err?.message || 'Unable to register right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>🏥</Text>
          <Text style={styles.appName}>Healthcare AI</Text>
          <Text style={styles.subtitle}>
            Create Your Healthcare Account
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.heading}>Create Account</Text>
          <Text style={styles.description}>
            Enter your details to get started.
          </Text>

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your full name"
            value={fullName}
            onChangeText={setFullName}
            returnKeyType="next"
          />

          <Text style={styles.label}>Email Address</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your email"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
            returnKeyType="next"
          />

          <Text style={styles.label}>Mobile Number</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your 10-digit mobile number"
            keyboardType="phone-pad"
            value={mobile}
            onChangeText={setMobile}
            returnKeyType="next"
          />

          <Text style={styles.label}>Password</Text>

          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Create a password"
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
              returnKeyType="next"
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

          <Text style={styles.label}>Confirm Password</Text>

          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Confirm your password"
              secureTextEntry={!showConfirmPassword}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              returnKeyType="done"
            />

            <Pressable
              style={styles.eyeButton}
              onPress={() =>
                setShowConfirmPassword(!showConfirmPassword)
              }
            >
              <MaterialCommunityIcons
                name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
                size={23}
                color="#1677C8"
              />
            </Pressable>
          </View>

          <Text style={styles.label}>Register As</Text>

          <View style={styles.roleContainer}>
            <Pressable
              style={[
                styles.roleButton,
                role === 'Patient' && styles.selectedRole,
              ]}
              onPress={() => setRole('Patient')}
            >
              <Text
                style={[
                  styles.roleText,
                  role === 'Patient' && styles.selectedRoleText,
                ]}
              >
                👤 Patient
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.roleButton,
                role === 'Doctor' && styles.selectedRole,
              ]}
              onPress={() => setRole('Doctor')}
            >
              <Text
                style={[
                  styles.roleText,
                  role === 'Doctor' && styles.selectedRoleText,
                ]}
              >
                👨‍⚕️ Doctor
              </Text>
            </Pressable>
          </View>

          <Text style={styles.note}>
            Doctor accounts will require verification and approval.
          </Text>

          <Pressable
            style={[styles.registerButton, submitting && { opacity: 0.7 }]}
            onPress={handleRegister}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.registerButtonText}>Create Account</Text>
            )}
          </Pressable>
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
    fontSize: 50,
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
    marginBottom: 22,
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#173B5E',
    marginBottom: 8,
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
    marginBottom: 17,
  },

  passwordContainer: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F8FC',
    borderWidth: 1,
    borderColor: '#E1EAF2',
    borderRadius: 11,
    marginBottom: 17,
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

  roleContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
  },

  roleButton: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: '#D8E4EF',
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },

  selectedRole: {
    backgroundColor: '#1677C8',
    borderColor: '#1677C8',
  },

  roleText: {
    color: '#173B5E',
    fontWeight: '600',
  },

  selectedRoleText: {
    color: '#FFFFFF',
  },

  note: {
    fontSize: 11,
    color: '#718096',
    marginBottom: 20,
  },

  registerButton: {
    backgroundColor: '#1677C8',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },

  registerButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },

  footer: {
    textAlign: 'center',
    color: '#8A9AAA',
    fontSize: 12,
    marginTop: 23,
  },
});
