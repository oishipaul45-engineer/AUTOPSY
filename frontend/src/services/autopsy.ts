import { apiFetch } from "./researchAccess";
import type { Validation } from "../components/HybridEvidence";
import { runAdvanced } from "./advanced";
export interface InvestigationRequest {
  prompt: string;
  failed_output: string;
  expected_result: string;
  model: string;
  repeats: number;
}

export interface Evaluation {
  relevance: number;
  clarity: number;
  completeness: number;
  adherence: number;
  explanation: string;
}

export interface Replay {
  id: string;
  repeat: number;
  output: string;
  score: number;
  validation?: Validation;
  ai_score?: number;
  semantic_score?: number;
  hybrid_score?: number;
  evaluation: Evaluation;
}

export interface Experiment {
  id: string;
  type: string;
  fragment?: string;
  replacement?: string;
  prompt: string;
  hypothesis?: string;
  repeats: number;
  status: string;
  average_score?: number;
  score_variation?: number | null;
  impact?: number;
  outputs?: Replay[];
}

export interface Evidence {
  experiment_id: string;
  fragment?: string;
  replacement?: string;
  baseline_score: number;
  modified_score: number;
  impact: number;
  repeats: number;
  interpretation: string;
}

export interface Investigation {
  case_id: string;
  created_at: string;
  status: string;
  original_prompt: string;
  failed_output: string;
  expected_result: string;
  model: string;
  actual_model?: string;
  repeats: number;
  mutation_count: number;
  experiment_count: number;
  planned_model_calls: number;
  completed_model_calls?: number;
  baseline_score?: number;
  best_score?: number;
  improvement?: number;
  best_experiment_id?: string;
  best_tested_prompt?: string;
  experiments: Experiment[];
  evidence: Evidence[];
  reconstructed_prompt: string | null;
  limitations?: string;
  message: string;
}

const API =
  (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await apiFetch(`${API}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

export async function prepareInvestigation(
  data: InvestigationRequest
): Promise<Investigation> {
  if (data.model !== "gemini") {
    throw new Error(
      "Live experimentation currently supports Gemini only."
    );
  }

  return runAdvanced(data);
}

