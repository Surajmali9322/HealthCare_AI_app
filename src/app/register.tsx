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

interface RegisterErrors {
  fullName?: string;
  email?: string;
  mobile?: string;
  qualification?: string;
  password?: string;
  confirmPassword?: string;
  form?: string;
}

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  if (!password) return { score: 0, label: '', color: '#E2E8F0' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: '#DC2626' };
  if (score <= 2) return { score: 2, label: 'Fair', color: '#D97706' };
  if (score === 3) return { score: 3, label: 'Good', color: '#2563EB' };
  return { score: 4, label: 'Strong', color: '#16A34A' };
}

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();

  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const mobileRef = useRef<ComponentRef<typeof TextInput>>(null);
  const qualRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [qualification, setQualification] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'Patient' | 'Doctor'>('Patient');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});

  const clearError = (field: keyof RegisterErrors) => {
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
  };

  const handleRegister = async () => {
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.replace(/\D/g, '');
    const cleanQualification = qualification.trim();

    const nextErrors: RegisterErrors = {};
    const namePattern = /^[\p{L}][\p{L}\s'-]*$/u;
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const mobilePattern = /^[6-9]\d{9}$/;

    if (!cleanName) {
      nextErrors.fullName = 'Full name is required.';
    } else if (!namePattern.test(cleanName)) {
      nextErrors.fullName = 'Please enter a valid full name.';
    }

    if (!cleanEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!emailPattern.test(cleanEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!cleanMobile) {
      nextErrors.mobile = 'Mobile number is required.';
    } else if (!mobilePattern.test(cleanMobile)) {
      nextErrors.mobile = 'Enter a valid 10-digit Indian mobile number.';
    }

    if (role === 'Doctor' && !cleanQualification) {
      nextErrors.qualification = 'Medical qualification is required for doctors.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must contain at least 8 characters.';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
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
      const res = await register({
        name: cleanName,
        email: cleanEmail,
        mobile: cleanMobile,
        password,
        role: apiRole,
        ...(apiRole === 'doctor' ? { qualification: cleanQualification } : {}),
      });
      Alert.alert(
        'Account Created',
        `Welcome ${res.user.name}! Your ${res.user.role} account is ready.`
      );
      router.replace('/(tabs)');
    } catch (err: any) {
      const msg = err?.message || 'Unable to register right now.';
      setErrors({ form: msg });
      Alert.alert('Registration Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const strength = getPasswordStrength(password);

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator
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
            Choose your account type and enter your details.
          </Text>

          {errors.form && (
            <View style={styles.errorBanner}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
              <Text style={styles.errorBannerText}>{errors.form}</Text>
            </View>
          )}

          <Text style={styles.label}>Register As</Text>

          <View style={styles.roleContainer}>
            <Pressable
              style={[
                styles.roleButton,
                role === 'Patient' && styles.selectedRole,
              ]}
              onPress={() => {
                setRole('Patient');
                clearError('qualification');
              }}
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
                role === 'Doctor' && styles.selectedDoctorRole,
              ]}
              onPress={() => {
                setRole('Doctor');
                clearError('form');
              }}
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

          {role === 'Doctor' && (
            <Text style={styles.note}>
              Doctor accounts require a valid medical qualification.
            </Text>
          )}

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={[styles.input, errors.fullName && styles.inputError]}
            placeholder="Enter your full name"
            placeholderTextColor="#8A9AAA"
            value={fullName}
            onChangeText={(text) => {
              setFullName(text);
              clearError('fullName');
            }}
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          {errors.fullName && <Text style={styles.fieldError}>{errors.fullName}</Text>}

          <Text style={styles.label}>Email Address</Text>
          <TextInput
            ref={emailRef}
            style={[styles.input, errors.email && styles.inputError]}
            placeholder="Enter your email"
            placeholderTextColor="#8A9AAA"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              clearError('email');
            }}
            returnKeyType="next"
            onSubmitEditing={() => mobileRef.current?.focus()}
          />
          {errors.email && <Text style={styles.fieldError}>{errors.email}</Text>}

          <Text style={styles.label}>Mobile Number</Text>
          <TextInput
            ref={mobileRef}
            style={[styles.input, errors.mobile && styles.inputError]}
            placeholder="Enter your 10-digit mobile number"
            placeholderTextColor="#8A9AAA"
            keyboardType="phone-pad"
            maxLength={10}
            value={mobile}
            onChangeText={(text) => {
              setMobile(text);
              clearError('mobile');
            }}
            returnKeyType="next"
            onSubmitEditing={() =>
              role === 'Doctor' ? qualRef.current?.focus() : passwordRef.current?.focus()
            }
          />
          {errors.mobile && <Text style={styles.fieldError}>{errors.mobile}</Text>}

          {role === 'Doctor' && (
            <>
              <Text style={styles.label}>Medical Qualification</Text>
              <TextInput
                ref={qualRef}
                style={[styles.input, errors.qualification && styles.inputError]}
                placeholder="e.g. MBBS, MD (Internal Medicine)"
                placeholderTextColor="#8A9AAA"
                value={qualification}
                onChangeText={(text) => {
                  setQualification(text);
                  clearError('qualification');
                }}
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
              {errors.qualification && (
                <Text style={styles.fieldError}>{errors.qualification}</Text>
              )}
            </>
          )}

          <Text style={styles.label}>Password</Text>

          <View style={[styles.passwordContainer, errors.password && styles.inputError]}>
            <TextInput
              ref={passwordRef}
              style={styles.passwordInput}
              placeholder="Create a password"
              placeholderTextColor="#8A9AAA"
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                clearError('password');
              }}
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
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

          {password.length > 0 && (
            <View style={styles.strengthWrap}>
              <View style={styles.strengthTrack}>
                <View
                  style={[
                    styles.strengthBar,
                    {
                      width: `${(strength.score / 4) * 100}%`,
                      backgroundColor: strength.color,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.strengthLabel, { color: strength.color }]}>
                {strength.label}
              </Text>
            </View>
          )}

          <Text style={styles.label}>Confirm Password</Text>

          <View style={[styles.passwordContainer, errors.confirmPassword && styles.inputError]}>
            <TextInput
              ref={confirmRef}
              style={styles.passwordInput}
              placeholder="Confirm your password"
              placeholderTextColor="#8A9AAA"
              secureTextEntry={!showConfirmPassword}
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                clearError('confirmPassword');
              }}
              returnKeyType="done"
              onSubmitEditing={handleRegister}
            />

            <Pressable
              style={styles.eyeButton}
              onPress={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              <MaterialCommunityIcons
                name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
                size={23}
                color={role === 'Doctor' ? '#0F766E' : '#1677C8'}
              />
            </Pressable>
          </View>
          {errors.confirmPassword && (
            <Text style={styles.fieldError}>{errors.confirmPassword}</Text>
          )}

          <Pressable
            style={[
              styles.registerButton,
              role === 'Doctor' && styles.doctorRegisterButton,
              submitting && { opacity: 0.7 },
            ]}
            onPress={handleRegister}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.registerButtonText}>Create {role} Account</Text>
            )}
          </Pressable>

          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Already have an account? </Text>
            <Pressable onPress={() => router.replace('/login')}>
              <Text style={styles.loginLink}>Login</Text>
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
    marginBottom: 24,
  },
  logo: {
    fontSize: 48,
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
    marginBottom: 18,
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
    marginBottom: 14,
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
    marginBottom: 12,
  },
  roleButton: {
    flex: 1,
    height: 46,
    borderWidth: 1,
    borderColor: '#D8E4EF',
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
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
    color: '#173B5E',
    fontWeight: '600',
  },
  selectedRoleText: {
    color: '#FFFFFF',
  },
  note: {
    fontSize: 11.5,
    color: '#0F766E',
    marginBottom: 12,
  },
  input: {
    height: 49,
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
    height: 49,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F8FC',
    borderWidth: 1,
    borderColor: '#E1EAF2',
    borderRadius: 11,
    marginBottom: 8,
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
  strengthWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  strengthTrack: {
    flex: 1,
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  strengthBar: {
    height: '100%',
    borderRadius: 3,
  },
  strengthLabel: {
    fontSize: 11.5,
    fontWeight: 'bold',
    width: 48,
    textAlign: 'right',
  },
  registerButton: {
    backgroundColor: '#1677C8',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  doctorRegisterButton: {
    backgroundColor: '#0F766E',
  },
  registerButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
  },
  loginText: {
    color: '#718096',
    fontSize: 13,
  },
  loginLink: {
    color: '#1677C8',
    fontSize: 13,
    fontWeight: 'bold',
  },
  footer: {
    textAlign: 'center',
    color: '#8A9AAA',
    fontSize: 12,
    marginTop: 22,
  },
});
