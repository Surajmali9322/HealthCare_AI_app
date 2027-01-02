import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/services/authContext';

export default function AuthWelcomeModal() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [dismissed, setDismissed] = useState(false);

  const visible = !isAuthenticated && !dismissed;

  const goToLogin = () => {
    setDismissed(true);
    router.push('/login');
  };

  const goToRegister = () => {
    setDismissed(true);
    router.push('/register');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => setDismissed(true)}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Pressable
            style={styles.closeBtn}
            onPress={() => setDismissed(true)}
          >
            <MaterialCommunityIcons name="close" size={20} color="#64748B" />
          </Pressable>

          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name="hospital-box-outline"
              size={38}
              color="#1677C8"
            />
          </View>

          <Text style={styles.title}>Welcome to Healthcare AI</Text>
          <Text style={styles.subtitle}>
            Sign in or create your account to access medical records, PDF reports, and your personalised Graph-RAG AI assistant.
          </Text>

          <Pressable style={styles.primaryBtn} onPress={goToLogin}>
            <Text style={styles.primaryBtnText}>Sign In</Text>
          </Pressable>

          <Pressable style={styles.secondaryBtn} onPress={goToRegister}>
            <Text style={styles.secondaryBtnText}>Create Account</Text>
          </Pressable>

          <Pressable
            style={styles.guestBtn}
            onPress={() => setDismissed(true)}
          >
            <Text style={styles.guestBtnText}>Continue as Guest</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    elevation: 8,
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E8F4FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#173B5E',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 22,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#1677C8',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  secondaryBtn: {
    width: '100%',
    backgroundColor: '#E8F4FF',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  secondaryBtnText: {
    color: '#145A91',
    fontSize: 15,
    fontWeight: 'bold',
  },
  guestBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  guestBtnText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
});
