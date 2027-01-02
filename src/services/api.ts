
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  mobile?: string | null;
  qualification?: string | null;
  role: 'patient' | 'doctor' | string;
  created_at?: string | null;
}

export interface DoctorDashboardSummary {
  doctor: AuthUser;
  stats: {
    authorised_patients: number;
    total_records: number;
    total_documents: number;
  };
  patients: AuthUser[];
  recent_records: {
    id: number;
    title: string;
    record_type?: string | null;
    patient_id: number;
    section_name?: string | null;
  }[];
  recent_documents: {
    id: number;
    title: string;
    file_name: string;
    page_count?: number | null;
    patient_id: number;
  }[];
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface HealthRecord {
  id: number;
  title: string;
  description?: string | null;
  record_type?: string | null;
  source_name?: string | null;
  section_name?: string | null;
  patient_id: number;
  doctor_id?: number | null;
  created_at?: string | null;
}

export interface MedicalDocument {
  id: number;
  title: string;
  file_name: string;
  file_path: string;
  file_type: string;
  page_count?: number | null;
  source_metadata?: string | null;
  patient_id: number;
  created_at?: string | null;
}

export interface CitationStatement {
  statement: string;
  source_document?: string | null;
  page_number?: number | null;
  section_name?: string | null;
  supporting_evidence?: string | null;
  graph_path?: string | null;
}

export interface EvidenceItem {
  source_document: string;
  page_number: number;
  section_name: string;
  supporting_evidence: string;
  score: number;
  source_type: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantAskResponse {
  answer: string;
  output_type: 'diagnosis' | 'knowledge' | 'greeting' | 'thanks' | 'help' | string;
  source_document?: string | null;
  page_number?: number | null;
  section_name?: string | null;
  supporting_evidence?: string | null;
  graph_path?: string | null;
  graph_paths: string[];
  allergy_alerts: string[];
  statements: CitationStatement[];
  evidence: EvidenceItem[];
  confidence_score?: number;
  confidence_label?: 'high' | 'medium' | 'low' | 'no_evidence' | 'conversational' | string;
  follow_up_questions?: string[];
  llm_model: string;
  trace_id: string;
  langfuse_enabled: boolean;
}

export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;

  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.replace(/\/+$/, '');
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;

  if (typeof hostUri === 'string' && hostUri.length > 0) {
    const host = hostUri.split(':')[0];

    if (
      host &&
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) &&
      host !== '127.0.0.1'
    ) {
      return `http://${host}:8000`;
    }
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }

  return 'http://127.0.0.1:8000';
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    isFormData?: boolean;
  } = {}
): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const headers: Record<string, string> = {};

  if (!options.isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.isFormData
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  const responseText = await response.text();

  let data: any = null;

  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = { detail: responseText };
  }

  if (!response.ok) {
    const message =
      (data && (data.detail || data.message)) ||
      `Request failed (${response.status})`;

    throw new Error(
      typeof message === 'string'
        ? message
        : JSON.stringify(message)
    );
  }

  return data as T;
}

export async function uploadPdfToBackend(
  token: string,
  file: {
    uri: string;
    name: string;
    mimeType?: string;
  },
  title?: string,
  patientId?: number
) {
  const parameters: Record<string, string> = {};

  if (title) {
    parameters.title = title;
  }

  if (patientId !== undefined) {
    parameters.patient_id = String(patientId);
  }

  const response = await FileSystem.uploadAsync(
    `${getApiBaseUrl()}/documents/upload`,
    file.uri,
    {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      mimeType: file.mimeType || 'application/pdf',
      parameters,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  let data: any;

  try {
    data = response.body ? JSON.parse(response.body) : null;
  } catch {
    data = { detail: response.body };
  }

  if (response.status < 200 || response.status >= 300) {
    const message =
      (data && (data.detail || data.message)) ||
      `Upload failed (${response.status})`;

    throw new Error(
      typeof message === 'string'
        ? message
        : JSON.stringify(message)
    );
  }

  return data as {
    document: MedicalDocument;
    chunks_created: number;
    pages_extracted: number;
    sections_found: string[];
    vector_backend: string;
  };
}

export async function downloadPdfFromBackend(
  token: string,
  documentId: number
): Promise<string> {
  if (!FileSystem.cacheDirectory) {
    throw new Error('Device cache directory is not available.');
  }

  const fileUri =
    `${FileSystem.cacheDirectory}document-${documentId}-${Date.now()}.pdf`;

  const response = await FileSystem.downloadAsync(
    `${getApiBaseUrl()}/documents/${documentId}/file`,
    fileUri,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (response.status !== 200) {
    throw new Error(`PDF download failed (${response.status})`);
  }

  return response.uri;
}
