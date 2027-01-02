
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useRouter } from 'expo-router';
import DoctorDashboard from '@/components/doctor-dashboard';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/services/authContext';

export default function HomeScreen() {
  const router = useRouter();
  const { user, token, isAuthenticated, logout } = useAuth();
  const [summary, setSummary] = useState<{ records?: number; docs?: number; graph?: string } | null>(null);

  useEffect(() => {
    apiRequest<{ entities: Record<string, number>; relationships: Record<string, number> }>('/graph/summary')
      .then((res) => {
        setSummary((prev) => ({
          ...prev,
          graph: `${res.entities.diseases} diseases • ${res.entities.drugs} drugs • ${res.entities.symptoms} symptoms`,
        }));
      })
      .catch(() => {});

    if (token) {
      Promise.all([
        apiRequest<any[]>('/records/?limit=50', { token }),
        apiRequest<any[]>('/documents/', { token }),
      ])
        .then(([recs, docs]) => {
          setSummary((prev) => ({ ...prev, records: recs.length, docs: docs.length }));
        })
        .catch(() => {});
    }
  }, [token]);

  if (isAuthenticated && user?.role?.toLowerCase() === 'doctor') {
    return <DoctorDashboard />;
  }

  return (
    <ScrollView style={styles.container}>
      
      <View style={styles.header}>
        <View>
          <Text style={styles.appName}>Healthcare AI</Text>
          <Text style={styles.subtitle}>
            Your Personal Healthcare Assistant
          </Text>
        </View>

        <Pressable
          style={styles.settingsButton}
          onPress={() => router.push('/settings')}
        >
          <Text style={styles.settingsIcon}>⚙️</Text>
        </Pressable>
      </View>

      <View style={styles.welcome}>
        <Text style={styles.welcomeTitle}>
          {isAuthenticated && user ? `Hello, ${user.name}! 👋` : 'Hello! 👋'}
        </Text>
        <Text style={styles.welcomeText}>
          {isAuthenticated && user
            ? `Signed in as ${user.role.toUpperCase()}${
                summary?.records !== undefined ? ` • ${summary.records} loaded records, ${summary.docs ?? 0} PDFs` : ''
              }`
            : summary?.graph || 'Sign in to access your records & Graph-RAG AI'}
        </Text>
        <Pressable
          style={{
            alignSelf: 'flex-start',
            marginTop: 10,
            backgroundColor: isAuthenticated ? '#E8F4FF' : '#1677C8',
            paddingHorizontal: 14,
            paddingVertical: 7,
            borderRadius: 10,
          }}
          onPress={() => {
            if (isAuthenticated) {
              logout();
              router.replace('/login');
            } else {
              router.push('/login');
            }
          }}
        >
          <Text
            style={{
              color: isAuthenticated ? '#145A91' : '#FFFFFF',
              fontWeight: 'bold',
              fontSize: 12,
            }}
          >
            {isAuthenticated ? 'Logout' : 'Login / Register'}
          </Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.aiCard}
        onPress={() => router.push('/assistant')}
      >
        <Text style={styles.aiIcon}>🤖</Text>
        <View style={styles.aiContent}>
          <Text style={styles.aiTitle}>AI Assistant</Text>
          <Text style={styles.aiDescription}>
            Ask your healthcare questions
          </Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>
        Our Services
      </Text>

      <View style={styles.grid}>

        <Pressable
          style={[styles.card, { backgroundColor: '#E8F4FF' }]}
          onPress={() => router.push('/medicine')}
        >
          <Text style={styles.cardIcon}>💊</Text>
          <Text style={styles.cardTitle}>Medicine Info</Text>
          <Text style={styles.cardDescription}>
            Medicine details
          </Text>
        </Pressable>

        <Pressable
          style={[styles.card, { backgroundColor: '#EAF8F0' }]}
          onPress={() => router.push('/reports')}
        >
          <Text style={styles.cardIcon}>📄</Text>
          <Text style={styles.cardTitle}>Medical Reports</Text>
          <Text style={styles.cardDescription}>
            View your reports
          </Text>
        </Pressable>

        <Pressable
          style={[styles.card, { backgroundColor: '#F2EEFF' }]}
          onPress={() => router.push('/profile')}
        >
          <Text style={styles.cardIcon}>👤</Text>
          <Text style={styles.cardTitle}>Patient Profile</Text>
          <Text style={styles.cardDescription}>
            Patient information
          </Text>
        </Pressable>

        <Pressable
          style={[styles.card, { backgroundColor: '#FFF3E5' }]}
          onPress={() => router.push('/records')}
        >
          <Text style={styles.cardIcon}>🩺</Text>
          <Text style={styles.cardTitle}>Health Records</Text>
          <Text style={styles.cardDescription}>
            Health history
          </Text>
        </Pressable>

      </View>

      <Text style={styles.footer}>
        Your health matters to us ❤️
      </Text>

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
    paddingHorizontal: 22,
    paddingBottom: 25,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  appName: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  subtitle: {
    fontSize: 12,
    color: '#E4F1FF',
    marginTop: 5,
  },

  settingsButton: {
    backgroundColor: '#FFFFFF',
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },

  settingsIcon: {
    fontSize: 21,
  },

  welcome: {
    padding: 22,
    paddingBottom: 15,
  },

  welcomeTitle: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#18324B',
  },

  welcomeText: {
    fontSize: 15,
    color: '#65788A',
    marginTop: 6,
  },

  aiCard: {
    backgroundColor: '#1677C8',
    marginHorizontal: 20,
    padding: 20,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },

  aiIcon: {
    fontSize: 35,
    marginRight: 15,
  },

  aiContent: {
    flex: 1,
  },

  aiTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  aiDescription: {
    fontSize: 12,
    color: '#E4F1FF',
    marginTop: 5,
  },

  arrow: {
    fontSize: 30,
    color: '#FFFFFF',
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#18324B',
    marginHorizontal: 22,
    marginTop: 28,
    marginBottom: 15,
  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },

  card: {
    width: '48%',
    minHeight: 145,
    borderRadius: 15,
    padding: 15,
    marginBottom: 14,
    justifyContent: 'center',
  },

  cardIcon: {
    fontSize: 30,
    marginBottom: 12,
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#18324B',
  },

  cardDescription: {
    fontSize: 11,
    color: '#65788A',
    marginTop: 6,
  },

  footer: {
    textAlign: 'center',
    color: '#8293A3',
    marginTop: 15,
    marginBottom: 30,
    fontSize: 13,
  },
});
