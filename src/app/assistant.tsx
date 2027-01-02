import { useLocalSearchParams, useRouter } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AssistantAskResponse, ChatTurn, apiRequest } from '@/services/api';
import { useAuth } from '@/services/authContext';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
  meta?: AssistantAskResponse;
}

const DEFAULT_STARTERS = [
  'I have fever and sore throat',
  'Tell me about Paracetamol and its safety',
  'What causes high blood pressure?',
  'Check allergy safety for Ibuprofen',
];

const PDF_STARTERS = [
  'Summarize this PDF document',
  'What key findings or values are listed?',
  'Are there any recommendations or follow-up notes?',
];

function formatTime(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getConfidenceStyle(label?: string): { text: string; bg: string; fg: string } {
  switch (label) {
    case 'high':
      return { text: 'HIGH CONFIDENCE', bg: '#E6F4EA', fg: '#137333' };
    case 'medium':
      return { text: 'MEDIUM CONFIDENCE', bg: '#FEF7E0', fg: '#B06000' };
    case 'low':
      return { text: 'LOW CONFIDENCE', bg: '#FCE8E6', fg: '#C5221F' };
    case 'no_evidence':
      return { text: 'NO EVIDENCE', bg: '#F1F3F4', fg: '#5F6368' };
    case 'conversational':
      return { text: 'ASSISTANT', bg: '#E8F4FF', fg: '#145A91' };
    default:
      return { text: 'EVIDENCE', bg: '#E8F4FF', fg: '#145A91' };
  }
}

export default function AssistantScreen() {
  const router = useRouter();

  const { documentId, patientId } = useLocalSearchParams<{
    documentId?: string;
    patientId?: string;
  }>();

  const { token, user, isAuthenticated } = useAuth();

  const selectedDocumentId = documentId ? Number(documentId) : undefined;
  const selectedPatientId = patientId ? Number(patientId) : undefined;

  const validDocumentId =
    selectedDocumentId !== undefined && Number.isInteger(selectedDocumentId)
      ? selectedDocumentId
      : undefined;

  const validPatientId =
    selectedPatientId !== undefined && Number.isInteger(selectedPatientId)
      ? selectedPatientId
      : undefined;

  const buildWelcomeMessage = (): ChatMessage => ({
    id: 'welcome',
    sender: 'bot',
    timestamp: formatTime(),
    text: validDocumentId
      ? 'Hello! I am focused on your selected medical PDF. Ask anything about it and I will reply using only that document with page & section citations.'
      : 'Hello! I am your Healthcare Graph-RAG AI Assistant. Ask about symptoms, diseases, medicines, allergies, or your uploaded medical PDFs. I remember recent turns for follow-up questions.',
  });

  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([buildWelcomeMessage()]);
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({});

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messages, isTyping]);

  const toggleEvidence = (id: string) => {
    setExpandedEvidenceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const clearChat = () => {
    setMessages([buildWelcomeMessage()]);
    setExpandedEvidenceIds({});
    setMessage('');
  };

  const sendMessage = async (overrideText?: string) => {
    const userText = (overrideText ?? message).trim();
    if (!userText || isTyping) {
      return;
    }

    if (!isAuthenticated || !token) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          sender: 'bot',
          timestamp: formatTime(),
          text: 'Please login first so I can safely access your authorised healthcare records and medical PDFs.',
        },
      ]);
      return;
    }

    const recentHistory: ChatTurn[] = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text.slice(0, 1500),
      }));

    setMessages((previous) => [
      ...previous,
      {
        id: Date.now().toString(),
        text: userText,
        sender: 'user',
        timestamp: formatTime(),
      },
    ]);

    if (!overrideText) {
      setMessage('');
    }
    setIsTyping(true);

    try {
      const res = await apiRequest<AssistantAskResponse>('/assistant/ask', {
        method: 'POST',
        token,
        body: {
          question: userText,
          history: recentHistory,
          ...(validDocumentId !== undefined ? { document_id: validDocumentId } : {}),
          ...(validPatientId !== undefined ? { patient_id: validPatientId } : {}),
        },
      });

      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          text: res.answer,
          timestamp: formatTime(),
          meta: res,
        },
      ]);
    } catch (err: any) {
      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          timestamp: formatTime(),
          text: `Error reaching AI Backend: ${err?.message || 'Unknown error'}`,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const starters = validDocumentId !== undefined ? PDF_STARTERS : DEFAULT_STARTERS;
  const showStarters = messages.length <= 1 && !isTyping;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Pressable onPress={() => router.back()}>
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>

          {messages.length > 1 && (
            <Pressable style={styles.clearBtn} onPress={clearChat}>
              <Text style={styles.clearBtnText}>Clear Chat</Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.title}>AI Assistant 🤖</Text>

        <Text style={styles.subtitle}>
          {user
            ? `Graph-RAG • ${user.name} (${user.role})`
            : 'Login required for personalised evidence'}
        </Text>

        {validDocumentId !== undefined && (
          <View style={styles.contextPill}>
            <Text style={styles.contextPillText}>
              📄 Focused PDF ID: {validDocumentId}
            </Text>
          </View>
        )}
      </View>

      {!isAuthenticated && (
        <Pressable style={styles.loginBanner} onPress={() => router.push('/login')}>
          <Text style={styles.loginBannerText}>
            🔐 Sign in as Patient or Authorised Doctor to query AI with evidence ›
          </Text>
        </Pressable>
      )}

      <ScrollView
        ref={scrollViewRef}
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((item) => {
          const hasDetails = Boolean(
            item.meta?.source_document ||
              (item.meta?.graph_paths && item.meta.graph_paths.length > 0) ||
              (item.meta?.statements && item.meta.statements.length > 0)
          );
          const isExpanded = Boolean(expandedEvidenceIds[item.id]);
          const conf = getConfidenceStyle(item.meta?.confidence_label);

          return (
            <View
              key={item.id}
              style={[
                styles.messageBox,
                item.sender === 'user' ? styles.userMessage : styles.botMessage,
              ]}
            >
              {item.meta?.output_type && (
                <View style={styles.badgeRow}>
                  <View style={styles.badgeGroup}>
                    <Text style={styles.typeBadge}>
                      {item.meta.output_type.toUpperCase()}
                    </Text>
                    <View style={[styles.confBadge, { backgroundColor: conf.bg }]}>
                      <Text style={[styles.confBadgeText, { color: conf.fg }]}>
                        {conf.text}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.traceBadge}>{item.timestamp}</Text>
                </View>
              )}

              <Text
                style={[
                  styles.messageText,
                  item.sender === 'user' ? styles.userText : styles.botText,
                ]}
              >
                {item.text}
              </Text>

              {!item.meta?.output_type && (
                <Text
                  style={[
                    styles.timeOnly,
                    item.sender === 'user' ? styles.timeUser : styles.timeBot,
                  ]}
                >
                  {item.timestamp}
                </Text>
              )}

              {item.meta?.allergy_alerts && item.meta.allergy_alerts.length > 0 && (
                <View style={styles.alertBox}>
                  {item.meta.allergy_alerts.map((alert, i) => (
                    <Text key={i} style={styles.alertText}>
                      ⚠️ {alert}
                    </Text>
                  ))}
                </View>
              )}

              {hasDetails && (
                <Pressable
                  style={styles.evidenceToggle}
                  onPress={() => toggleEvidence(item.id)}
                >
                  <Text style={styles.evidenceToggleText}>
                    {isExpanded ? '▾ Hide Sources & Graph Path' : '▸ View Sources & Graph Path'}
                    {item.meta?.evidence?.length ? ` (${item.meta.evidence.length})` : ''}
                  </Text>
                </Pressable>
              )}

              {isExpanded && (
                <>
                  {item.meta?.graph_paths && item.meta.graph_paths.length > 0 && (
                    <View style={styles.evidenceBox}>
                      <Text style={styles.evidenceHeading}>🕸️ Graph Path</Text>
                      {item.meta.graph_paths.slice(0, 4).map((path, i) => (
                        <Text key={i} style={styles.graphPathText}>
                          • {path}
                        </Text>
                      ))}
                    </View>
                  )}

                  {item.meta?.source_document && (
                    <View style={styles.evidenceBox}>
                      <Text style={styles.evidenceHeading}>📄 Source & Evidence</Text>
                      <Text style={styles.metaLine}>
                        Document: {item.meta.source_document}
                      </Text>
                      <Text style={styles.metaLine}>
                        Page: {item.meta.page_number ?? 'N/A'} | Section:{' '}
                        {item.meta.section_name ?? 'N/A'}
                      </Text>
                      {item.meta.supporting_evidence && (
                        <Text style={styles.snippetText}>
                          &ldquo;{item.meta.supporting_evidence}&rdquo;
                        </Text>
                      )}
                    </View>
                  )}

                  {item.meta?.statements && item.meta.statements.length > 0 && (
                    <View style={styles.evidenceBox}>
                      <Text style={styles.evidenceHeading}>
                        🔍 Statement Citations ({item.meta.statements.length})
                      </Text>
                      {item.meta.statements.slice(0, 3).map((st, idx) => (
                        <View key={idx} style={styles.statementItem}>
                          <Text style={styles.statementMeta}>
                            [{idx + 1}] {st.source_document || 'Knowledge Graph'}
                            {st.page_number ? ` • p.${st.page_number}` : ''}
                            {st.section_name ? ` • ${st.section_name}` : ''}
                          </Text>
                          {st.graph_path && (
                            <Text style={styles.statementPath}>Path: {st.graph_path}</Text>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </>
              )}

              {item.meta?.follow_up_questions &&
                item.meta.follow_up_questions.length > 0 &&
                !isTyping && (
                  <View style={styles.followUpWrap}>
                    <Text style={styles.followUpLabel}>Suggested follow-ups:</Text>
                    <View style={styles.chipRow}>
                      {item.meta.follow_up_questions.map((fq, idx) => (
                        <Pressable
                          key={idx}
                          style={styles.followUpChip}
                          onPress={() => sendMessage(fq)}
                        >
                          <Text style={styles.followUpChipText}>{fq}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

              {item.meta?.llm_model && (
                <Text style={styles.modelFooter}>
                  Model: {item.meta.llm_model}
                  {typeof item.meta.confidence_score === 'number'
                    ? ` • Score: ${item.meta.confidence_score.toFixed(2)}`
                    : ''}
                  {' • '}Trace: {item.meta.trace_id}
                </Text>
              )}
            </View>
          );
        })}

        {showStarters && (
          <View style={styles.starterSection}>
            <Text style={styles.starterTitle}>Try asking:</Text>
            <View style={styles.chipRow}>
              {starters.map((prompt, idx) => (
                <Pressable
                  key={idx}
                  style={styles.starterChip}
                  onPress={() => sendMessage(prompt)}
                >
                  <Text style={styles.starterChipText}>{prompt}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {isTyping && (
          <View style={styles.typingBox}>
            <ActivityIndicator size="small" color="#1677C8" />
            <Text style={styles.typingText}>
              Analyzing evidence with LangGraph & Graph-RAG...
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.inputArea}>
        <TextInput
          style={styles.input}
          placeholder="Ask about symptoms, medicines, or your PDF..."
          placeholderTextColor="#8A9AAA"
          value={message}
          onChangeText={setMessage}
          multiline
        />

        <Pressable
          style={[styles.sendButton, (isTyping || !message.trim()) && styles.disabledButton]}
          onPress={() => sendMessage()}
          disabled={isTyping || !message.trim()}
        >
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F8FC',
  },

  header: {
    backgroundColor: '#1677C8',
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },

  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },

  backText: {
    color: '#E4F1FF',
    fontSize: 15,
  },

  clearBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },

  clearBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },

  title: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  subtitle: {
    fontSize: 12,
    color: '#E4F1FF',
    marginTop: 4,
  },

  contextPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    marginTop: 8,
  },

  contextPillText: {
    fontSize: 11.5,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  loginBanner: {
    backgroundColor: '#FFF4E5',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F5D6A7',
  },

  loginBannerText: {
    color: '#8A4B08',
    fontSize: 12,
    fontWeight: '600',
  },

  chatArea: {
    flex: 1,
  },

  chatContent: {
    padding: 14,
    paddingBottom: 24,
  },

  messageBox: {
    maxWidth: '92%',
    padding: 12,
    borderRadius: 14,
    marginBottom: 12,
  },

  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#1677C8',
  },

  botMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE8F5',
  },

  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },

  userText: {
    color: '#FFFFFF',
  },

  botText: {
    color: '#18324B',
  },

  timeOnly: {
    fontSize: 9.5,
    marginTop: 5,
    alignSelf: 'flex-end',
  },

  timeUser: {
    color: '#DCEEFF',
  },

  timeBot: {
    color: '#8293A3',
  },

  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },

  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },

  typeBadge: {
    backgroundColor: '#E8F4FF',
    color: '#145A91',
    fontSize: 9.5,
    fontWeight: 'bold',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },

  confBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },

  confBadgeText: {
    fontSize: 9.5,
    fontWeight: 'bold',
  },

  traceBadge: {
    color: '#718096',
    fontSize: 10,
  },

  alertBox: {
    marginTop: 8,
    backgroundColor: '#FFF1F0',
    borderLeftWidth: 3,
    borderLeftColor: '#D93025',
    padding: 8,
    borderRadius: 6,
  },

  alertText: {
    color: '#A50E0E',
    fontSize: 12,
    fontWeight: '600',
  },

  evidenceToggle: {
    marginTop: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#EEF5FC',
    borderRadius: 8,
  },

  evidenceToggleText: {
    fontSize: 11.5,
    color: '#145A91',
    fontWeight: '600',
  },

  evidenceBox: {
    marginTop: 8,
    backgroundColor: '#F4F9FF',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D8E9FA',
  },

  evidenceHeading: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#145A91',
    marginBottom: 4,
  },

  graphPathText: {
    fontSize: 11,
    color: '#18324B',
    marginBottom: 2,
  },

  metaLine: {
    fontSize: 11,
    color: '#334E68',
    fontWeight: '600',
  },

  snippetText: {
    fontSize: 11,
    color: '#526B82',
    fontStyle: 'italic',
    marginTop: 3,
  },

  statementItem: {
    marginTop: 4,
  },

  statementMeta: {
    fontSize: 10.5,
    color: '#18324B',
    fontWeight: '600',
  },

  statementPath: {
    fontSize: 10,
    color: '#426783',
  },

  followUpWrap: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    paddingTop: 8,
  },

  followUpLabel: {
    fontSize: 10.5,
    color: '#65788A',
    fontWeight: '600',
    marginBottom: 6,
  },

  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },

  followUpChip: {
    backgroundColor: '#F0F7FF',
    borderWidth: 1,
    borderColor: '#C5DFF8',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },

  followUpChipText: {
    color: '#145A91',
    fontSize: 11.5,
    fontWeight: '600',
  },

  starterSection: {
    marginTop: 6,
    marginBottom: 12,
  },

  starterTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#526B82',
    marginBottom: 8,
  },

  starterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C5DFF8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },

  starterChipText: {
    color: '#1677C8',
    fontSize: 12,
    fontWeight: '600',
  },

  modelFooter: {
    fontSize: 9.5,
    color: '#8293A3',
    marginTop: 8,
  },

  typingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },

  typingText: {
    color: '#526B82',
    fontSize: 12,
  },

  inputArea: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#DCE8F5',
    alignItems: 'flex-end',
    gap: 8,
  },

  input: {
    flex: 1,
    maxHeight: 90,
    backgroundColor: '#F4F8FC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#18324B',
  },

  sendButton: {
    backgroundColor: '#1677C8',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },

  disabledButton: {
    opacity: 0.5,
  },

  sendText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
