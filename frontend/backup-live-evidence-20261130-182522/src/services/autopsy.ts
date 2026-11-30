export interface InvestigationRequest {
  prompt: string;
  failed_output: string;
  expected_result: string;
  model: string;
  repeats: number;
}

export interface Experiment {
  id: string;
  type: string;
  fragment?: string;
  prompt: string;
  hypothesis?: string;
  repeats: number;
  status: string;
}

export interface Investigation {
  case_id: string;
  created_at: string;
  status: string;
  original_prompt: string;
  failed_output: string;
  expected_result: string;
  model: string;
  repeats: number;
  mutation_count: number;
  experiment_count: number;
  planned_model_calls: number;
  experiments: Experiment[];
  evidence: unknown[];
  reconstructed_prompt: string | null;
  message: string;
}

const API =
  import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:8001";

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

export async function prepareInvestigation(
  data: InvestigationRequest
): Promise<Investigation> {

  const response = await fetch(
    `${API}/api/investigate/prepare`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new Error(
      typeof error?.detail === "string"
        ? error.detail
        : `Investigation failed (${response.status})`
    );
  }

  return response.json();
}
