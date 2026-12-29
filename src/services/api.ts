import Constants from 'expo-constants';
import { Platform } from 'react-native';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  mobile?: string | null;
  role: 'patient' | 'doctor' | string;
  created_at?: string | null;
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

export interface AssistantAskResponse {
  answer: string;
  output_type: 'diagnosis' | 'knowledge' | string;
  source_document?: string | null;
  page_number?: number | null;
  section_name?: string | null;
  supporting_evidence?: string | null;
  graph_path?: string | null;
  graph_paths: string[];
  allergy_alerts: string[];
  statements: CitationStatement[];
  evidence: EvidenceItem[];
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
    if (host && /^\d{1,3}(\.\d{1,3}){3}$/.test(host) && host !== '127.0.0.1') {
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

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!response.ok) {
    const message =
      (data && (data.detail || data.message)) ||
      `Request failed (${response.status})`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }

  return data as T;
}

export async function uploadPdfToBackend(
  token: string,
  file: { uri: string; name: string; mimeType?: string },
  title?: string,
  patientId?: number
) {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name || 'report.pdf',
    type: file.mimeType || 'application/pdf',
  } as any);
  if (title) {
    formData.append('title', title);
  }
  if (patientId !== undefined) {
    formData.append('patient_id', String(patientId));
  }

  return apiRequest<{
    document: MedicalDocument;
    chunks_created: number;
    pages_extracted: number;
    sections_found: string[];
    vector_backend: string;
  }>('/documents/upload', {
    method: 'POST',
    token,
    body: formData,
    isFormData: true,
  });
}
