
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { useRouter } from 'expo-router';
import { useAuth } from '@/services/authContext';

export default function SettingsScreen() {
  const router = useRouter();
  const { logout } = useAuth();

  return (
    <ScrollView style={styles.container}>
      
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backButton}>‹ Back</Text>
        </Pressable>

        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <Text style={styles.sectionTitle}>Account Settings</Text>

      <View style={styles.card}>
        <Pressable onPress={() => router.push('/profile')}>
          <Text style={styles.item}>👤  My Profile</Text>
        </Pressable>
        <Text style={styles.item}>🔒  Privacy & Security</Text>
        <Text style={styles.item}>🔔  Notifications</Text>
      </View>

      <Text style={styles.sectionTitle}>App Settings</Text>

      <View style={styles.card}>
        <Text style={styles.item}>🌙  Appearance</Text>
        <Text style={styles.item}>🌐  Language</Text>
        <Text style={styles.item}>ℹ️  About Healthcare AI</Text>
      </View>

      <Pressable
        style={styles.logoutButton}
        onPress={() => {
          logout();
          router.replace('/login');
        }}
      >
        <Text style={styles.logoutText}>Logout</Text>
      </Pressable>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F8FC',
  },

  header: {
    backgroundColor: '#1677C8',
    paddingTop: 55,
    paddingHorizontal: 20,
    paddingBottom: 25,
  },

  backButton: {
    color: '#FFFFFF',
    fontSize: 16,
    marginBottom: 15,
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: 'bold',
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#18324B',
    marginHorizontal: 20,
    marginTop: 25,
    marginBottom: 12,
  },

  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    borderRadius: 12,
    padding: 18,
  },

  item: {
    fontSize: 16,
    color: '#18324B',
    paddingVertical: 13,
  },

  logoutButton: {
    backgroundColor: '#E53935',
    marginHorizontal: 20,
    marginTop: 30,
    marginBottom: 40,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },

  logoutText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
