
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  AuthUser,
  HealthRecord,
  MedicalDocument,
  apiRequest,
  downloadPdfFromBackend,
} from '@/services/api';

import { useAuth } from '@/services/authContext';

export default function RecordsScreen() {
  const router = useRouter();

  const { token, user, isAuthenticated } = useAuth();

  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [myPatients, setMyPatients] = useState<AuthUser[]>([]);

  const [selectedPatientId, setSelectedPatientId] =
    useState<number | null>(null);

  const [loading, setLoading] = useState(false);

  const [openingPdfId, setOpeningPdfId] =
    useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);

  const isDoctor = user?.role.toLowerCase() === 'doctor';

  // Load authorised patients
  const loadPatients = useCallback(async () => {
    if (!token || !isDoctor) return;

    try {
      const pats = await apiRequest<AuthUser[]>(
        '/users/my-patients',
        { token }
      );

      setMyPatients(pats);
    } catch {
      // Patient list is optional.
    }
  }, [token, isDoctor]);

  // Load records and PDF documents
  const loadData = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setError(null);

    try {
      const recQuery =
        selectedPatientId !== null
          ? `/records/?patient_id=${selectedPatientId}&limit=30`
          : '/records/?limit=30';

      const docQuery =
        selectedPatientId !== null
          ? `/documents/?patient_id=${selectedPatientId}`
          : '/documents/';

      const [recRes, docRes] = await Promise.all([
        apiRequest<HealthRecord[]>(recQuery, { token }),
        apiRequest<MedicalDocument[]>(docQuery, { token }),
      ]);

      setRecords(recRes);
      setDocuments(docRes);
    } catch (err: any) {
      setError(err?.message || 'Unable to load records.');
    } finally {
      setLoading(false);
    }
  }, [token, selectedPatientId]);

  // Open PDF
  const handleOpenPdf = async (doc: MedicalDocument) => {
    if (!token) {
      Alert.alert(
        'Login Required',
        'Please login again to open this PDF.'
      );
      return;
    }

    try {
      setOpeningPdfId(doc.id);

      const localUri = await downloadPdfFromBackend(
        token,
        doc.id
      );

      const available = await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert(
          'PDF Downloaded',
          `PDF saved on the device at:\n${localUri}`
        );
        return;
      }

      await Sharing.shareAsync(localUri, {
        mimeType: 'application/pdf',
        dialogTitle: `Open ${doc.title}`,
        UTI: 'com.adobe.pdf',
      });

    } catch (err: any) {
      Alert.alert(
        'Unable to Open PDF',
        err?.message ||
          'Something went wrong while opening the PDF.'
      );
    } finally {
      setOpeningPdfId(null);
    }
  };

  // Ask AI about selected PDF
  const handleAskAI = (doc: MedicalDocument) => {
    router.push({
      pathname: '/assistant',
      params: {
        documentId: String(doc.id),
        patientId: String(doc.patient_id),
      },
    });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPatients();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPatients]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            loadPatients();
            loadData();
          }}
        />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backButton}>‹ Back</Text>
        </Pressable>

        <Text style={styles.headerTitle}>
          Health Records
        </Text>

        <Text style={styles.headerSubtitle}>
          {user
            ? `Authorised view for ${user.name} (${user.role})`
            : 'Login to view permitted records'}
        </Text>
      </View>

      {!isAuthenticated ? (
        <View style={styles.emptySection}>
          <Text style={styles.emptyIcon}>🔐</Text>

          <Text style={styles.emptyTitle}>
            Login Required
          </Text>

          <Text style={styles.emptyDescription}>
            Patients and authorised doctors can only view
            records they are permitted to access.
          </Text>

          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.push('/login')}
          >
            <Text style={styles.primaryBtnText}>
              Go to Login
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.body}>

          {/* Doctor Patient Filter */}
          {isDoctor && (
            <View style={styles.filterSection}>
              <Text style={styles.filterTitle}>
                My Authorised Patients ({myPatients.length})
              </Text>

              {myPatients.length === 0 ? (
                <Text style={styles.mutedText}>
                  No patients have authorised you yet.
                  Ask a patient to grant access from their
                  Profile screen.
                </Text>
              ) : (
                <View style={styles.chipRow}>
                  <Pressable
                    style={[
                      styles.chip,
                      selectedPatientId === null &&
                        styles.chipActive,
                    ]}
                    onPress={() => setSelectedPatientId(null)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selectedPatientId === null &&
                          styles.chipTextActive,
                      ]}
                    >
                      All Permitted
                    </Text>
                  </Pressable>

                  {myPatients.map((pat) => (
                    <Pressable
                      key={pat.id}
                      style={[
                        styles.chip,
                        selectedPatientId === pat.id &&
                          styles.chipActive,
                      ]}
                      onPress={() =>
                        setSelectedPatientId(pat.id)
                      }
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selectedPatientId === pat.id &&
                            styles.chipTextActive,
                        ]}
                      >
                        {pat.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}

          {loading && (
            <ActivityIndicator
              size="small"
              color="#1677C8"
              style={{ marginBottom: 12 }}
            />
          )}

          {error && (
            <Text style={styles.errorText}>{error}</Text>
          )}

          {/* Statistics */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statNum}>
                {records.length}
              </Text>

              <Text style={styles.statLabel}>
                Loaded Records
              </Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statNum}>
                {documents.length}
              </Text>

              <Text style={styles.statLabel}>
                PDF Documents
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => router.push('/reports')}
            >
              <Text style={styles.secondaryBtnText}>
                + Upload PDF Report
              </Text>
            </Pressable>

            <Pressable
              style={styles.secondaryBtn}
              onPress={() => router.push('/assistant')}
            >
              <Text style={styles.secondaryBtnText}>
                Ask AI Assistant
              </Text>
            </Pressable>
          </View>

          {/* PDF Documents */}
          <Text style={styles.sectionTitle}>
            Medical PDF Documents
          </Text>

          {documents.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.mutedText}>
                No PDF documents uploaded yet.
              </Text>
            </View>
          ) : (
            documents.map((doc) => (
              <View key={doc.id} style={styles.card}>
                <Text style={styles.title}>
                  📄 {doc.title}
                </Text>

                <Text style={styles.meta}>
                  File: {doc.file_name}
                </Text>

                <Text style={styles.meta}>
                  Pages: {doc.page_count ?? 0}
                  {' • '}
                  Patient ID: {doc.patient_id}
                </Text>

                {/* View PDF Button */}
                <Pressable
                  style={[
                    styles.viewPdfBtn,
                    openingPdfId === doc.id &&
                      styles.disabledBtn,
                  ]}
                  disabled={openingPdfId !== null}
                  onPress={() => handleOpenPdf(doc)}
                >
                  {openingPdfId === doc.id ? (
                    <ActivityIndicator
                      color="#FFFFFF"
                      size="small"
                    />
                  ) : (
                    <Text style={styles.viewPdfText}>
                      📄 View PDF
                    </Text>
                  )}
                </Pressable>

                {/* Ask AI About This PDF Button */}
                <Pressable
                  style={styles.askPdfBtn}
                  onPress={() => handleAskAI(doc)}
                >
                  <Text style={styles.askPdfText}>
                    🤖 Ask AI about this PDF
                  </Text>
                </Pressable>
              </View>
            ))
          )}

          {/* Healthcare Records */}
          <Text style={styles.sectionTitle}>
            Permitted Healthcare Records
          </Text>

          {records.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.mutedText}>
                No records available for your account.
              </Text>
            </View>
          ) : (
            records.map((rec) => (
              <View key={rec.id} style={styles.card}>
                <Text style={styles.title}>
                  {rec.title}
                </Text>

                {rec.description && (
                  <Text style={styles.description}>
                    {rec.description}
                  </Text>
                )}

                <Text style={styles.meta}>
                  Source: {rec.source_name || 'N/A'}
                  {' • '}
                  Section: {rec.section_name || 'General'}
                </Text>

                <Text style={styles.meta}>
                  Patient ID: {rec.patient_id}
                  {rec.doctor_id
                    ? ` • Doctor ID: ${rec.doctor_id}`
                    : ''}
                </Text>
              </View>
            ))
          )}

        </View>
      )}
    </ScrollView>
  );
}


// Styles
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F8FC',
  },

  header: {
    backgroundColor: '#1677C8',
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 22,
  },

  backButton: {
    color: '#FFFFFF',
    fontSize: 16,
    marginBottom: 10,
  },

  headerTitle: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  headerSubtitle: {
    fontSize: 13,
    color: '#E4F1FF',
    marginTop: 4,
  },

  body: {
    padding: 16,
    paddingBottom: 32,
  },

  filterSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },

  filterTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#18324B',
    marginBottom: 8,
  },

  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  chip: {
    backgroundColor: '#F4F8FC',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },

  chipActive: {
    backgroundColor: '#1677C8',
    borderColor: '#1677C8',
  },

  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#18324B',
  },

  chipTextActive: {
    color: '#FFFFFF',
  },

  emptySection: {
    alignItems: 'center',
    padding: 30,
    marginTop: 20,
  },

  emptyIcon: {
    fontSize: 42,
    marginBottom: 10,
  },

  emptyTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#18324B',
  },

  emptyDescription: {
    textAlign: 'center',
    color: '#65788A',
    marginTop: 8,
    marginBottom: 18,
    lineHeight: 20,
  },

  primaryBtn: {
    backgroundColor: '#1677C8',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },

  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },

  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },

  statNum: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1677C8',
  },

  statLabel: {
    fontSize: 12,
    color: '#65788A',
    marginTop: 2,
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },

  secondaryBtn: {
    flex: 1,
    backgroundColor: '#E8F4FF',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },

  secondaryBtnText: {
    color: '#145A91',
    fontWeight: 'bold',
    fontSize: 12.5,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#18324B',
    marginTop: 10,
    marginBottom: 8,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },

  title: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#18324B',
  },

  description: {
    fontSize: 13,
    color: '#4B6378',
    marginTop: 5,
    lineHeight: 18,
  },

  meta: {
    fontSize: 11.5,
    color: '#718096',
    marginTop: 5,
  },

  mutedText: {
    color: '#718096',
    fontSize: 13,
  },

  errorText: {
    color: '#C62828',
    marginBottom: 10,
    fontSize: 13,
  },

  viewPdfBtn: {
    backgroundColor: '#1677C8',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 12,
  },

  viewPdfText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  askPdfBtn: {
    backgroundColor: '#E8F4FF',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 8,
  },

  askPdfText: {
    color: '#145A91',
    fontSize: 14,
    fontWeight: 'bold',
  },

  disabledBtn: {
    opacity: 0.6,
  },
});
