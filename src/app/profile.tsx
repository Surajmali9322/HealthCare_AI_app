import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AuthUser, apiRequest } from '@/services/api';
import { useAuth } from '@/services/authContext';

interface PermissionItem {
  id: number;
  doctor_id: number;
  patient_id: number;
  is_active: boolean;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, token, isAuthenticated, logout } = useAuth();

  const [doctors, setDoctors] = useState<AuthUser[]>([]);
  const [authorisedDocIds, setAuthorisedDocIds] = useState<number[]>([]);
  const [myPatients, setMyPatients] = useState<AuthUser[]>([]);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [grantingId, setGrantingId] = useState<number | null>(null);

  const loadAccessData = useCallback(async () => {
    if (!token || !user) return;
    setLoadingAccess(true);
    setAccessError(null);
    try {
      if (user.role.toLowerCase() === 'patient') {
        const [docList, permList] = await Promise.all([
          apiRequest<AuthUser[]>('/users/doctors', { token }),
          apiRequest<PermissionItem[]>('/users/permissions', { token }),
        ]);
        setDoctors(docList);
        setAuthorisedDocIds(
          permList.filter((p) => p.is_active).map((p) => p.doctor_id)
        );
      } else if (user.role.toLowerCase() === 'doctor') {
        const patients = await apiRequest<AuthUser[]>('/users/my-patients', {
          token,
        });
        setMyPatients(patients);
      }
    } catch (err: any) {
      setAccessError(err?.message || 'Unable to load access control data.');
    } finally {
      setLoadingAccess(false);
    }
  }, [token, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAccessData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAccessData]);

  const handleAuthoriseDoctor = async (doctor: AuthUser) => {
    if (!token || !user) return;
    setGrantingId(doctor.id);
    try {
      await apiRequest<PermissionItem>('/users/permissions', {
        method: 'POST',
        token,
        body: { doctor_id: doctor.id, patient_id: user.id },
      });
      setAuthorisedDocIds((prev) =>
        prev.includes(doctor.id) ? prev : [...prev, doctor.id]
      );
      Alert.alert(
        'Access Granted',
        `${doctor.name} is now authorised to view your records and reports.`
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not grant permission.');
    } finally {
      setGrantingId(null);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backButton}>‹ Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Profile</Text>
        <Text style={styles.headerSubtitle}>
          Account & Role-Based Access Control
        </Text>
      </View>

      <View style={styles.profileSection}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {user?.role === 'doctor' ? '👨‍⚕️' : '👤'}
          </Text>
        </View>
        <Text style={styles.patientName}>{user?.name || 'Guest User'}</Text>
        <Text style={styles.patientRole}>
          {(user?.role || 'Not logged in').toUpperCase()}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Account Information</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Full Name</Text>
        <Text style={styles.value}>{user?.name || 'Not logged in'}</Text>
        <View style={styles.divider} />
        <Text style={styles.label}>Email</Text>
        <Text style={styles.value}>{user?.email || 'Not logged in'}</Text>
        <View style={styles.divider} />
        <Text style={styles.label}>Mobile Number</Text>
        <Text style={styles.value}>{user?.mobile || 'Not added yet'}</Text>
        <View style={styles.divider} />
        <Text style={styles.label}>Role</Text>
        <Text style={styles.value}>{user?.role || 'Not logged in'}</Text>
        {user?.role.toLowerCase() === 'doctor' && (
          <>
            <View style={styles.divider} />
            <Text style={styles.label}>Qualification</Text>
            <Text style={styles.value}>{user.qualification || 'Not added yet'}</Text>
          </>
        )}
      </View>

      {isAuthenticated && user?.role.toLowerCase() === 'patient' && (
        <>
          <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
            Authorised Doctors (Access Control)
          </Text>
          <View style={styles.card}>
            {accessError && <Text style={styles.errorText}>{accessError}</Text>}
            {loadingAccess ? (
              <ActivityIndicator size="small" color="#1677C8" />
            ) : doctors.length === 0 ? (
              <Text style={styles.muted}>No registered doctors found.</Text>
            ) : (
              doctors.map((doc, idx) => {
                const isAllowed = authorisedDocIds.includes(doc.id);
                return (
                  <View key={doc.id}>
                    {idx > 0 && <View style={styles.divider} />}
                    <View style={styles.accessRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.value}>{doc.name}</Text>
                        {doc.qualification && (
                          <Text style={styles.qualText}>{doc.qualification}</Text>
                        )}
                        <Text style={styles.label}>{doc.email}</Text>
                      </View>
                      {isAllowed ? (
                        <View style={styles.allowedBadge}>
                          <Text style={styles.allowedBadgeText}>
                            Authorised
                          </Text>
                        </View>
                      ) : (
                        <Pressable
                          style={[
                            styles.authoriseBtn,
                            grantingId === doc.id && { opacity: 0.6 },
                          ]}
                          onPress={() => handleAuthoriseDoctor(doc)}
                          disabled={grantingId === doc.id}
                        >
                          <Text style={styles.authoriseBtnText}>
                            {grantingId === doc.id ? 'Saving...' : 'Authorise'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </>
      )}

      {isAuthenticated && user?.role.toLowerCase() === 'doctor' && (
        <>
          <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
            My Authorised Patients ({myPatients.length})
          </Text>
          <View style={styles.card}>
            {accessError && <Text style={styles.errorText}>{accessError}</Text>}
            {loadingAccess ? (
              <ActivityIndicator size="small" color="#1677C8" />
            ) : myPatients.length === 0 ? (
              <Text style={styles.muted}>
                No patients have granted you access yet.
              </Text>
            ) : (
              myPatients.map((pat, idx) => (
                <View key={pat.id}>
                  {idx > 0 && <View style={styles.divider} />}
                  <Text style={styles.value}>{pat.name}</Text>
                  <Text style={styles.label}>
                    ID: {pat.id} • {pat.email}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      )}

      <View style={styles.buttonWrap}>
        {isAuthenticated ? (
          <Pressable
            style={styles.logoutBtn}
            onPress={() => {
              logout();
              router.replace('/login');
            }}
          >
            <Text style={styles.btnText}>Logout</Text>
          </Pressable>
        ) : (
          <Pressable
            style={styles.loginBtn}
            onPress={() => router.push('/login')}
          >
            <Text style={styles.btnText}>Sign In</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F8FC' },
  header: {
    backgroundColor: '#1677C8',
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 22,
  },
  backButton: { color: '#FFFFFF', fontSize: 16, marginBottom: 10 },
  headerTitle: { fontSize: 25, fontWeight: 'bold', color: '#FFFFFF' },
  headerSubtitle: { fontSize: 13, color: '#E4F1FF', marginTop: 4 },
  profileSection: { alignItems: 'center', marginVertical: 20 },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#E8F4FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontSize: 38 },
  patientName: { fontSize: 21, fontWeight: 'bold', color: '#18324B' },
  patientRole: { fontSize: 12, fontWeight: 'bold', color: '#1677C8', marginTop: 4 },
  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#18324B',
    marginHorizontal: 16,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  label: { fontSize: 12, color: '#718096' },
  qualText: { fontSize: 12, color: '#0F766E', fontWeight: '600', marginTop: 2 },
  value: { fontSize: 15, fontWeight: '600', color: '#18324B', marginTop: 3 },
  muted: { fontSize: 13, color: '#718096' },
  errorText: { fontSize: 13, color: '#C62828', marginBottom: 8 },
  divider: { height: 1, backgroundColor: '#E6EEF6', marginVertical: 12 },
  accessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  allowedBadge: {
    backgroundColor: '#E6F4EA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  allowedBadgeText: { color: '#137333', fontSize: 11.5, fontWeight: 'bold' },
  authoriseBtn: {
    backgroundColor: '#1677C8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  authoriseBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: 'bold' },
  buttonWrap: { padding: 16, marginTop: 8, marginBottom: 30 },
  loginBtn: {
    backgroundColor: '#1677C8',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  logoutBtn: {
    backgroundColor: '#D93025',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 15 },
});
