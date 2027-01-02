import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { DoctorDashboardSummary, apiRequest } from '@/services/api';
import { useAuth } from '@/services/authContext';

export default function DoctorDashboard() {
  const router = useRouter();
  const { user, token, logout } = useAuth();

  const [dashboard, setDashboard] = useState<DoctorDashboardSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DoctorDashboardSummary>('/users/doctor-dashboard', {
        token,
      });
      setDashboard(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load doctor dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDashboard();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDashboard]);

  const stats = dashboard?.stats;
  const patients = dashboard?.patients || [];
  const recentDocs = dashboard?.recent_documents || [];
  const recentRecords = dashboard?.recent_records || [];
  const qualification = dashboard?.doctor?.qualification || user?.qualification;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={loadDashboard} />
      }
    >
      <View style={styles.header}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={styles.portalBadge}>DOCTOR CLINICAL PORTAL</Text>
          <Text style={styles.doctorName}>
            {user?.name?.toLowerCase().startsWith('dr')
              ? user.name
              : `Dr. ${user?.name || 'Doctor'}`}
          </Text>
          <Text style={styles.qualification}>
            {qualification || 'Qualification not added yet'}
          </Text>
        </View>

        <Pressable
          style={styles.settingsBtn}
          onPress={() => router.push('/settings')}
        >
          <Text style={styles.settingsIcon}>⚙️</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {error && <Text style={styles.errorText}>{error}</Text>}

        {loading && !dashboard && (
          <ActivityIndicator size="small" color="#0F766E" style={{ marginBottom: 14 }} />
        )}

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.authorised_patients ?? 0}</Text>
            <Text style={styles.statLabel}>Patients</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.total_records ?? 0}</Text>
            <Text style={styles.statLabel}>Records</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.total_documents ?? 0}</Text>
            <Text style={styles.statLabel}>PDFs</Text>
          </View>
        </View>

        <Pressable
          style={styles.aiCard}
          onPress={() => router.push('/assistant')}
        >
          <Text style={styles.aiIcon}>🩺</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.aiTitle}>Clinical AI Assistant</Text>
            <Text style={styles.aiSubtitle}>
              Query patient PDFs & Graph-RAG with citations and allergy alerts
            </Text>
          </View>
          <Text style={styles.aiArrow}>›</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>Clinical Workspace</Text>
        <View style={styles.grid}>
          <Pressable
            style={[styles.toolCard, { backgroundColor: '#E6F7F5' }]}
            onPress={() => router.push('/records')}
          >
            <Text style={styles.toolIcon}>👥</Text>
            <Text style={styles.toolTitle}>Patient Records</Text>
            <Text style={styles.toolDesc}>Authorised patient files</Text>
          </Pressable>

          <Pressable
            style={[styles.toolCard, { backgroundColor: '#EAF2FF' }]}
            onPress={() => router.push('/reports')}
          >
            <Text style={styles.toolIcon}>📑</Text>
            <Text style={styles.toolTitle}>Medical PDFs</Text>
            <Text style={styles.toolDesc}>Review & upload reports</Text>
          </Pressable>

          <Pressable
            style={[styles.toolCard, { backgroundColor: '#FFF5E6' }]}
            onPress={() => router.push('/medicine')}
          >
            <Text style={styles.toolIcon}>💊</Text>
            <Text style={styles.toolTitle}>Drug Safety</Text>
            <Text style={styles.toolDesc}>Allergy & dosage reference</Text>
          </Pressable>

          <Pressable
            style={[styles.toolCard, { backgroundColor: '#F3EEFF' }]}
            onPress={() => router.push('/profile')}
          >
            <Text style={styles.toolIcon}>🎓</Text>
            <Text style={styles.toolTitle}>Doctor Profile</Text>
            <Text style={styles.toolDesc}>Qualification & access</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>
          Authorised Patients ({patients.length})
        </Text>
        {patients.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.mutedText}>
              No patients have granted you access yet. Ask a patient to authorise you from their Profile screen.
            </Text>
          </View>
        ) : (
          patients.map((pat) => (
            <Pressable
              key={pat.id}
              style={styles.listCard}
              onPress={() => router.push('/records')}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>{pat.name}</Text>
                <Text style={styles.listMeta}>
                  ID: {pat.id} • {pat.email}
                </Text>
              </View>
              <Text style={styles.openLink}>Records ›</Text>
            </Pressable>
          ))
        )}

        <Text style={styles.sectionTitle}>
          Recent Patient PDFs ({recentDocs.length})
        </Text>
        {recentDocs.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.mutedText}>No patient PDF reports available yet.</Text>
          </View>
        ) : (
          recentDocs.map((doc) => (
            <Pressable
              key={doc.id}
              style={styles.listCard}
              onPress={() =>
                router.push({
                  pathname: '/assistant',
                  params: {
                    documentId: String(doc.id),
                    patientId: String(doc.patient_id),
                  },
                })
              }
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>📄 {doc.title}</Text>
                <Text style={styles.listMeta}>
                  Patient ID: {doc.patient_id} • Pages: {doc.page_count ?? 0}
                </Text>
              </View>
              <Text style={styles.openLink}>Ask AI ›</Text>
            </Pressable>
          ))
        )}

        {recentRecords.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>
              Recent Clinical Records ({recentRecords.length})
            </Text>
            {recentRecords.map((rec) => (
              <View key={rec.id} style={styles.card}>
                <Text style={styles.listTitle}>{rec.title}</Text>
                <Text style={styles.listMeta}>
                  Patient ID: {rec.patient_id} • {rec.section_name || 'General'}
                </Text>
              </View>
            ))}
          </>
        )}

        <Pressable
          style={styles.logoutBtn}
          onPress={() => {
            logout();
            router.replace('/login');
          }}
        >
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F8F7' },
  content: { paddingBottom: 32 },
  header: {
    backgroundColor: '#0F766E',
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  portalBadge: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: '#CCFBF1',
    letterSpacing: 0.8,
  },
  doctorName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 4,
  },
  qualification: {
    fontSize: 12.5,
    color: '#E6FFFA',
    marginTop: 4,
  },
  settingsBtn: {
    backgroundColor: '#FFFFFF',
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsIcon: { fontSize: 20 },
  body: { padding: 16 },
  errorText: { color: '#C62828', fontSize: 13, marginBottom: 10 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D5E7E4',
  },
  statValue: { fontSize: 22, fontWeight: 'bold', color: '#0F766E' },
  statLabel: { fontSize: 11.5, color: '#526B68', marginTop: 2, fontWeight: '600' },
  aiCard: {
    backgroundColor: '#0F766E',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  aiIcon: { fontSize: 32 },
  aiTitle: { fontSize: 17, fontWeight: 'bold', color: '#FFFFFF' },
  aiSubtitle: { fontSize: 12, color: '#CCFBF1', marginTop: 3 },
  aiArrow: { fontSize: 28, color: '#FFFFFF' },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: 'bold',
    color: '#134E4A',
    marginTop: 8,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  toolCard: {
    width: '48%',
    minHeight: 118,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    justifyContent: 'center',
  },
  toolIcon: { fontSize: 26, marginBottom: 8 },
  toolTitle: { fontSize: 14, fontWeight: 'bold', color: '#18324B' },
  toolDesc: { fontSize: 11, color: '#526B82', marginTop: 3 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#D5E7E4',
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#D5E7E4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  listTitle: { fontSize: 14.5, fontWeight: 'bold', color: '#18324B' },
  listMeta: { fontSize: 11.5, color: '#64748B', marginTop: 3 },
  openLink: { fontSize: 12.5, fontWeight: 'bold', color: '#0F766E' },
  mutedText: { fontSize: 12.5, color: '#64748B', lineHeight: 18 },
  logoutBtn: {
    backgroundColor: '#E6F4F2',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  logoutText: { color: '#0F766E', fontWeight: 'bold', fontSize: 14 },
});
