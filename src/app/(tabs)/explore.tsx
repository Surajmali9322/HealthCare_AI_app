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
import { apiRequest } from '@/services/api';

const categories = [
  { id: '1', key: 'drugs', title: 'Medicines', icon: '💊', description: 'Drug info & safety' },
  { id: '2', key: 'diseases', title: 'Diseases', icon: '🦠', description: 'Conditions & diagnosis' },
  { id: '3', key: 'symptoms', title: 'Symptoms', icon: '🩺', description: 'Symptom links' },
  { id: '4', key: 'allergies', title: 'Allergies', icon: '⚠️', description: 'Allergy safety alerts' },
  { id: '5', key: 'doctors', title: 'Doctors', icon: '👨‍⚕️', description: 'Authorised physicians' },
];

export default function ExploreScreen() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Record<string, any[]>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = `?q=${encodeURIComponent(search.trim())}&category=${encodeURIComponent(selectedCategory)}&limit=15`;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      apiRequest<Record<string, any[]>>(`/graph/search${params}`)
        .then((res) => {
          if (active) setResults(res);
        })
        .catch((err: any) => {
          if (active) setError(err?.message || 'Unable to load knowledge graph.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, selectedCategory]);

  const flattenedItems = Object.entries(results).flatMap(([group, items]) =>
    (items || []).map((item) => ({ ...item, _group: group }))
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.heading}>Explore Health</Text>
        <Text style={styles.subtitle}>
          Live Knowledge Graph (Symptoms, Diseases, Drugs, Allergies, Doctors)
        </Text>
      </View>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search medicines, diseases, symptoms..."
          placeholderTextColor="#8A9AAA"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={styles.grid}>
        <Pressable
          style={[styles.chip, selectedCategory === 'all' && styles.chipActive]}
          onPress={() => setSelectedCategory('all')}
        >
          <Text style={[styles.chipText, selectedCategory === 'all' && styles.chipTextActive]}>
            All
          </Text>
        </Pressable>
        {categories.map((cat) => (
          <Pressable
            key={cat.id}
            style={[styles.chip, selectedCategory === cat.key && styles.chipActive]}
            onPress={() => setSelectedCategory(cat.key)}
          >
            <Text style={[styles.chipText, selectedCategory === cat.key && styles.chipTextActive]}>
              {cat.icon} {cat.title}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading && <ActivityIndicator size="small" color="#1677C8" style={{ marginVertical: 12 }} />}
      {error && <Text style={styles.errorText}>{error}</Text>}

      <Text style={styles.sectionTitle}>
        Results ({flattenedItems.length})
      </Text>

      {flattenedItems.map((item, idx) => (
        <View key={`${item._group}-${item.id ?? idx}`} style={styles.resultCard}>
          <Text style={styles.groupBadge}>{item._group.toUpperCase()}</Text>
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.cardDescription}>
            {item.usage_info || item.description || item.reaction || item.email || ''}
          </Text>
          {item.safety_notes && (
            <Text style={styles.safetyText}>Safety: {item.safety_notes}</Text>
          )}
          {item.severity && (
            <Text style={styles.safetyText}>Severity: {item.severity}</Text>
          )}
          {item.source_name && (
            <Text style={styles.sourceText}>Source: {item.source_name}</Text>
          )}
        </View>
      ))}

      {!loading && flattenedItems.length === 0 && (
        <Text style={styles.emptyText}>No matching knowledge graph items found.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F8FC' },
  content: { padding: 20, paddingBottom: 36 },
  header: { marginTop: 32, marginBottom: 16 },
  heading: { fontSize: 26, fontWeight: 'bold', color: '#173B5E' },
  subtitle: { fontSize: 13, color: '#718096', marginTop: 5 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  searchIcon: { fontSize: 17, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#173B5E' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  chipActive: { backgroundColor: '#1677C8', borderColor: '#1677C8' },
  chipText: { fontSize: 12, color: '#173B5E', fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: '#173B5E', marginBottom: 10 },
  resultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },
  groupBadge: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#1677C8',
    marginBottom: 4,
  },
  cardTitle: { fontSize: 15, fontWeight: 'bold', color: '#173B5E' },
  cardDescription: { fontSize: 12.5, color: '#4B6378', marginTop: 4, lineHeight: 18 },
  safetyText: { fontSize: 11.5, color: '#B45309', marginTop: 4, fontWeight: '600' },
  sourceText: { fontSize: 10.5, color: '#8293A3', marginTop: 4 },
  emptyText: { textAlign: 'center', color: '#718096', marginVertical: 20 },
  errorText: { color: '#C62828', marginBottom: 10, fontSize: 13 },
});
