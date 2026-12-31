import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest } from '@/services/api';

interface DrugItem {
  id: number;
  name: string;
  drug_class?: string;
  usage_info?: string;
  side_effects?: string;
  safety_notes?: string;
  allergy_group?: string;
  source_name?: string;
}

export default function MedicineScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [drugs, setDrugs] = useState<DrugItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      apiRequest<{ drugs: DrugItem[] }>(
        `/graph/search?category=drugs&q=${encodeURIComponent(query.trim())}`
      )
        .then((res) => {
          if (active) setDrugs(res.drugs || []);
        })
        .catch((err: any) => {
          if (active) setError(err?.message || 'Unable to load medicine information.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backButton}>‹ Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Medicine Information</Text>
        <Text style={styles.headerSubtitle}>
          Live Drug entities from Knowledge Graph with allergy safety
        </Text>
      </View>

      <View style={styles.body}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search drug name (e.g. Paracetamol, Amoxicillin)..."
          value={query}
          onChangeText={setQuery}
        />

        {loading && <ActivityIndicator size="small" color="#1677C8" style={{ marginBottom: 10 }} />}
        {error && <Text style={styles.errorText}>{error}</Text>}
        {!loading && !error && drugs.length === 0 && (
          <Text style={styles.emptyText}>No medicine records found in the Knowledge Graph.</Text>
        )}

        {drugs.map((drug) => (
          <View key={drug.id} style={styles.card}>
            <Text style={styles.drugName}>💊 {drug.name}</Text>
            {drug.drug_class && <Text style={styles.drugClass}>{drug.drug_class}</Text>}
            {drug.usage_info && <Text style={styles.text}>Uses: {drug.usage_info}</Text>}
            {drug.side_effects && <Text style={styles.text}>Side Effects: {drug.side_effects}</Text>}
            {drug.safety_notes && (
              <Text style={styles.safety}>Safety: {drug.safety_notes}</Text>
            )}
            {drug.allergy_group && (
              <Text style={styles.meta}>Allergy Group: {drug.allergy_group}</Text>
            )}
          </View>
        ))}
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
  body: { padding: 16, paddingBottom: 32 },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#DCE8F5',
    marginBottom: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  drugName: { fontSize: 16, fontWeight: 'bold', color: '#18324B' },
  drugClass: { fontSize: 12, color: '#1677C8', fontWeight: '600', marginTop: 2 },
  text: { fontSize: 13, color: '#4B6378', marginTop: 5, lineHeight: 18 },
  safety: { fontSize: 12.5, color: '#B45309', marginTop: 5, fontWeight: '600' },
  meta: { fontSize: 11, color: '#718096', marginTop: 4 },
  errorText: { color: '#C62828', fontSize: 13, marginBottom: 10 },
  emptyText: { color: '#718096', fontSize: 13, textAlign: 'center', marginTop: 16 },
});
