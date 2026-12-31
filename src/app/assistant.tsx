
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

import { AssistantAskResponse, apiRequest } from '@/services/api';
import { useAuth } from '@/services/authContext';

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  meta?: AssistantAskResponse;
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

  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'bot',
      text: validDocumentId
        ? 'Hello! You selected a medical PDF. Ask your question and I will answer using only that selected PDF.'
        : 'Hello! I am your Healthcare Graph-RAG AI Assistant. Ask about symptoms, diseases, drugs, or allergies and I will show source document, page, section, evidence, and graph path.',
    },
  ]);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messages, isTyping]);

  const sendMessage = async () => {
    if (message.trim() === '' || isTyping) {
      return;
    }

    if (!isAuthenticated || !token) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          sender: 'bot',
          text: 'Please login first so I can safely access your authorised healthcare records and medical PDFs.',
        },
      ]);
      return;
    }

    const userText = message.trim();

    setMessages((previous) => [
      ...previous,
      {
        id: Date.now().toString(),
        text: userText,
        sender: 'user',
      },
    ]);

    setMessage('');
    setIsTyping(true);

    try {
      const res = await apiRequest<AssistantAskResponse>(
        '/assistant/ask',
        {
          method: 'POST',
          token,
          body: {
            question: userText,
            ...(validDocumentId !== undefined
              ? { document_id: validDocumentId }
              : {}),
            ...(validPatientId !== undefined
              ? { patient_id: validPatientId }
              : {}),
          },
        }
      );

      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          text: res.answer,
          meta: res,
        },
      ]);
    } catch (err: any) {
      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 1).toString(),
          sender: 'bot',
          text: `Error reaching AI Backend: ${
            err?.message || 'Unknown error'
          }`,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.title}>AI Assistant 🤖</Text>

        <Text style={styles.subtitle}>
          {user
            ? `Graph-RAG • ${user.name} (${user.role})`
            : 'Login required for personalised evidence'}
        </Text>

        {validDocumentId !== undefined && (
          <Text style={styles.selectedPdfText}>
            📄 Selected PDF ID: {validDocumentId}
          </Text>
        )}
      </View>

      {!isAuthenticated && (
        <Pressable
          style={styles.loginBanner}
          onPress={() => router.push('/login')}
        >
          <Text style={styles.loginBannerText}>
            🔐 Sign in as Patient or Authorised Doctor to query AI with
            evidence ›
          </Text>
        </Pressable>
      )}

      <ScrollView
        ref={scrollViewRef}
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
      >
        {messages.map((item) => (
          <View
            key={item.id}
            style={[
              styles.messageBox,
              item.sender === 'user'
                ? styles.userMessage
                : styles.botMessage,
            ]}
          >
            {item.meta?.output_type && (
              <View style={styles.badgeRow}>
                <Text style={styles.typeBadge}>
                  {item.meta.output_type.toUpperCase()}
                </Text>

                <Text style={styles.traceBadge}>
                  {item.meta.trace_id}
                </Text>
              </View>
            )}

            <Text
              style={[
                styles.messageText,
                item.sender === 'user'
                  ? styles.userText
                  : styles.botText,
              ]}
            >
              {item.text}
            </Text>

            {item.meta?.allergy_alerts &&
              item.meta.allergy_alerts.length > 0 && (
                <View style={styles.alertBox}>
                  {item.meta.allergy_alerts.map((alert, i) => (
                    <Text key={i} style={styles.alertText}>
                      ⚠️ {alert}
                    </Text>
                  ))}
                </View>
              )}

            {item.meta?.graph_paths &&
              item.meta.graph_paths.length > 0 && (
                <View style={styles.evidenceBox}>
                  <Text style={styles.evidenceHeading}>
                    🕸️ Graph Path
                  </Text>

                  {item.meta.graph_paths.slice(0, 4).map((path, i) => (
                    <Text key={i} style={styles.graphPathText}>
                      • {path}
                    </Text>
                  ))}
                </View>
              )}

            {item.meta?.source_document && (
              <View style={styles.evidenceBox}>
                <Text style={styles.evidenceHeading}>
                  📄 Source & Evidence
                </Text>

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

            {item.meta?.statements &&
              item.meta.statements.length > 0 && (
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
                        <Text style={styles.statementPath}>
                          Path: {st.graph_path}
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              )}

            {item.meta?.llm_model && (
              <Text style={styles.modelFooter}>
                Model: {item.meta.llm_model} • Langfuse:{' '}
                {item.meta.langfuse_enabled
                  ? 'Connected'
                  : 'Local Trace'}
              </Text>
            )}
          </View>
        ))}

        {isTyping && (
          <View style={styles.typingBox}>
            <ActivityIndicator size="small" color="#1677C8" />

            <Text style={styles.typingText}>
              Running LangGraph (RAG + Graph-RAG)...
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.inputArea}>
        <TextInput
          style={styles.input}
          placeholder="e.g. I have fever and sore throat"
          value={message}
          onChangeText={setMessage}
          multiline
        />

        <Pressable
          style={[
            styles.sendButton,
            isTyping && styles.disabledButton,
          ]}
          onPress={sendMessage}
          disabled={isTyping}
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
    paddingBottom: 18,
  },

  backText: {
    color: '#E4F1FF',
    fontSize: 15,
    marginBottom: 6,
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

  selectedPdfText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginTop: 8,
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
    maxWidth: '90%',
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

  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },

  typeBadge: {
    backgroundColor: '#E8F4FF',
    color: '#145A91',
    fontSize: 10,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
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
    opacity: 0.6,
  },

  sendText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
