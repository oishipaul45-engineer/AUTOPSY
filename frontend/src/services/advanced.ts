import { apiFetch } from "./researchAccess";
import type { Investigation, InvestigationRequest } from './autopsy';

export interface EditRecord {
  before: string;
  after: string;
  reason: string;
  experiment_ids: string[];
}
export interface AdvancedInvestigation extends Investigation {
  mutation_method?: string;
  reconstruction_edits?: EditRecord[];
  reconstruction_score?: number | null;
  reconstruction_impact?: number | null;
  preliminary_evidence?: Investigation['evidence'];
  auxiliary_calls?: number;
}
export interface Progress {
  status: string;
  stage: string;
  completed_replays: number;
  total_replays: number;
  error?: string;
  result?: AdvancedInvestigation;
}
export interface HistoryItem {
  case_id: string;
  created_at: string;
  original_prompt: string;
  baseline_score: number;
  best_score: number;
  actual_model: string;
}
const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${API}/api/v2${path}`, { ...init, signal: AbortSignal.timeout(30000) });
  if (!res.ok) {
    const e = await res.json().catch(() => null);
    throw new Error(typeof e?.detail === 'string' ? e.detail : `Request failed (${res.status})`);
  }
  return res.json();
}
export async function runAdvanced(data: InvestigationRequest, onProgress?: (p: Progress) => void): Promise<AdvancedInvestigation> {
  const job = await call<{job_id: string}>('/jobs', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
  const end = Date.now() + 15 * 60 * 1000;
  while (Date.now() < end) {
    const p = await call<Progress>(`/jobs/${job.job_id}`);
    onProgress?.(p);
    window.dispatchEvent(new CustomEvent('autopsy-progress', {detail:p}));
    if (p.status === 'completed' && p.result) return p.result;
    if (p.status === 'failed') throw new Error(p.error || 'Investigation failed.');
    await new Promise(resolve => window.setTimeout(resolve, 1200));
  }
  throw new Error('Polling timed out. The server may still finish; check Evidence Archive later.');
}
export const listHistory = () => call<HistoryItem[]>('/history');
export const loadHistory = (id: string) => call<AdvancedInvestigation>(`/history/${encodeURIComponent(id)}`);
export const removeHistory = (id: string) => call<{deleted:boolean}>(`/history/${encodeURIComponent(id)}`, {method:'DELETE'});