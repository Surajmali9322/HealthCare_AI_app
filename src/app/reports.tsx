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
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';

import {
  MedicalDocument,
  apiRequest,
  downloadPdfFromBackend,
  uploadPdfToBackend,
} from '@/services/api';
import { useAuth } from '@/services/authContext';

export default function ReportsScreen() {
  const router = useRouter();
  const { token, user, isAuthenticated } = useAuth();

  const [selectedReport, setSelectedReport] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [openingPdfId, setOpeningPdfId] = useState<number | null>(null);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [lastUploadInfo, setLastUploadInfo] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    if (!token) return;
    setLoadingDocs(true);
    setDocsError(null);
    try {
      const docs = await apiRequest<MedicalDocument[]>('/documents/', { token });
      setDocuments(docs);
    } catch (err: any) {
      setDocsError(err?.message || 'Unable to load uploaded documents.');
    } finally {
      setLoadingDocs(false);
    }
  }, [token]);

  const handleOpenPdf = async (doc: MedicalDocument) => {
    if (!token) return;
    try {
      setOpeningPdfId(doc.id);
      const localUri = await downloadPdfFromBackend(token, doc.id);
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('PDF Downloaded', `Saved at:\n${localUri}`);
        return;
      }
      await Sharing.shareAsync(localUri, {
        mimeType: 'application/pdf',
        dialogTitle: `Open ${doc.title}`,
        UTI: 'com.adobe.pdf',
      });
    } catch (err: any) {
      Alert.alert('Unable to Open PDF', err?.message || 'Failed to open PDF.');
    } finally {
      setOpeningPdfId(null);
    }
  };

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
      loadDocuments();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDocuments]);

  const uploadReport = async () => {
    if (!isAuthenticated || !token) {
      Alert.alert('Login Required', 'Please login first to upload PDF medical reports.');
      router.push('/login');
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        return;
      }

      const file = result.assets[0];
      setSelectedReport(file.name);
      setUploading(true);
      setLastUploadInfo(null);

      const res = await uploadPdfToBackend(
        token,
        {
          uri: file.uri,
          name: file.name,
          mimeType: file.mimeType || 'application/pdf',
        },
        file.name.replace(/\.pdf$/i, ''),
        user?.role === 'patient' ? user.id : undefined
      );

      const msg = `Pages: ${res.pages_extracted} | Chunks: ${res.chunks_created} | Sections: ${res.sections_found.join(', ')}`;
      setLastUploadInfo(msg);
      Alert.alert('PDF Processed & Indexed', `${file.name}\n${msg}`);
      loadDocuments();
    } catch (error: any) {
      Alert.alert('Upload Failed', error?.message || 'Unable to upload PDF.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backButton}>‹ Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Medical Reports</Text>
        <Text style={styles.headerSubtitle}>
          Upload real PDFs — pages, sections & chunks are preserved for AI
        </Text>
      </View>

      <View style={styles.uploadSection}>
        <Text style={styles.uploadIcon}>📤</Text>
        <Text style={styles.uploadTitle}>Upload Medical Report (PDF)</Text>
        <Text style={styles.uploadDescription}>
          Text is extracted page-by-page with section headings and embeddings stored in PostgreSQL.
        </Text>

        <Pressable
          style={[styles.uploadButton, uploading && { opacity: 0.6 }]}
          onPress={uploadReport}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.uploadButtonText}>+ Choose & Upload PDF</Text>
          )}
        </Pressable>

        {selectedReport && (
          <View style={styles.selectedFile}>
            <Text style={styles.fileIcon}>📄</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.fileName}>{selectedReport}</Text>
              {lastUploadInfo && <Text style={styles.uploadInfo}>{lastUploadInfo}</Text>}
            </View>
          </View>
        )}
      </View>

      <View style={styles.listSection}>
        <Text style={styles.sectionTitle}>Stored Documents ({documents.length})</Text>
        {loadingDocs && <ActivityIndicator size="small" color="#1677C8" style={{ marginBottom: 10 }} />}
        {docsError && <Text style={styles.errorText}>{docsError}</Text>}
        {!isAuthenticated ? (
          <Text style={styles.muted}>Login to view your uploaded medical PDFs.</Text>
        ) : documents.length === 0 ? (
          <Text style={styles.muted}>No documents uploaded yet.</Text>
        ) : (
          documents.map((doc) => (
            <View key={doc.id} style={styles.docCard}>
              <Text style={styles.docTitle}>📄 {doc.title}</Text>
              <Text style={styles.docMeta}>File: {doc.file_name}</Text>
              <Text style={styles.docMeta}>
                Pages: {doc.page_count ?? 0} • Type: {doc.file_type}
              </Text>
              <View style={styles.docActions}>
                <Pressable
                  style={[styles.viewBtn, openingPdfId === doc.id && { opacity: 0.6 }]}
                  disabled={openingPdfId !== null}
                  onPress={() => handleOpenPdf(doc)}
                >
                  {openingPdfId === doc.id ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.viewBtnText}>View PDF</Text>
                  )}
                </Pressable>
                <Pressable style={styles.askBtn} onPress={() => handleAskAI(doc)}>
                  <Text style={styles.askBtnText}>Ask AI</Text>
                </Pressable>
              </View>
            </View>
          ))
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
  uploadSection: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  uploadIcon: { fontSize: 38, marginBottom: 8 },
  uploadTitle: { fontSize: 18, fontWeight: 'bold', color: '#18324B' },
  uploadDescription: {
    fontSize: 12.5,
    color: '#65788A',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 18,
  },
  uploadButton: {
    backgroundColor: '#1677C8',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  uploadButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
  selectedFile: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    backgroundColor: '#E8F4FF',
    padding: 10,
    borderRadius: 10,
    width: '100%',
    gap: 8,
  },
  fileIcon: { fontSize: 22 },
  fileName: { fontSize: 13, fontWeight: 'bold', color: '#18324B' },
  uploadInfo: { fontSize: 11, color: '#145A91', marginTop: 3 },
  listSection: { paddingHorizontal: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: '#18324B', marginBottom: 10 },
  muted: { color: '#718096', fontSize: 13 },
  errorText: { color: '#C62828', fontSize: 13, marginBottom: 10 },
  docCard: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  docTitle: { fontSize: 14.5, fontWeight: 'bold', color: '#18324B' },
  docMeta: { fontSize: 12, color: '#718096', marginTop: 4 },
  docActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  viewBtn: {
    flex: 1,
    backgroundColor: '#1677C8',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  viewBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: 'bold' },
  askBtn: {
    flex: 1,
    backgroundColor: '#E8F4FF',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  askBtnText: { color: '#145A91', fontSize: 13, fontWeight: 'bold' },
});
