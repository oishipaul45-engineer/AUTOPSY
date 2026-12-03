import { apiFetch } from "../services/researchAccess";
import AnimatedChart from "./AnimatedChart";
import { useEffect, useState } from "react";
import {
  Swords, Activity, Timer, Cpu, Download
} from "lucide-react";

import HybridEvidence from "./HybridEvidence";
import type { Validation } from "./HybridEvidence";

import "./ModelArena.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

interface ArenaReplay {
  output: string;
  score: number;
  validation?: Validation;
  ai_score?: number;
  semantic_score?: number;
  hybrid_score?: number;
  evaluation?: {
    explanation: string;
  };
}

interface ArenaResult {
  id: string;
  model: string;
  average_score: number;
  latency_seconds: number;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  outputs: ArenaReplay[];
}

interface Report {
  prompt: string;
  evaluation_model: string;
  results: ArenaResult[];
  winner: string | null;
  failures: {
    model: string;
    message: string;
    error_code: string;
  }[];
  limitations: string;
}

export default function ModelArena({
  prompt,
  onPromptChange
}: {
  prompt: string;
  onPromptChange: (value: string) => void;
}) {

  const [models, setModels] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [expected, setExpected] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [judgeModel, setJudgeModel] = useState("");

  useEffect(() => {

    apiFetch(`${API}/api/arena/models`)

      .then(r => {
        if (!r.ok) throw new Error("Models unavailable.");
        return r.json();
      })

      .then(data => {
        setModels(data.models);
        setJudgeModel(data.evaluation_model);
      })

      .catch(() => {
        setError("Could not load available Gemini models.");
      });

  }, []);

  function toggleModel(model: string) {

    setSelected(current => {

      if (current.includes(model)) {
        return current.filter(m => m !== model);
      }

      if (current.length >= 3) return current;

      return [...current, model];
    });

  }

  async function compare() {

    setLoading(true);
    setError("");
    setReport(null);

    try {

      const response = await apiFetch(
        `${API}/api/arena/compare`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prompt,
            expected_result: expected,
            models: selected
          }),
          signal: AbortSignal.timeout(300000)
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail : "Comparison failed."
        );
      }

      setReport(data);

    } catch (error) {

      setError(
        error instanceof Error
          ? error.message : "Comparison failed."
      );

    } finally {
      setLoading(false);
    }

  }

  function exportReport() {

    if (!report) return;

    const blob = new Blob(
      [JSON.stringify(report, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "autopsy-model-arena.json";
    link.click();

    window.setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );

  }

  const canRun =
    !loading &&
    selected.length >= 2 &&
    prompt.trim().length >= 3 &&
    expected.trim().length >= 3;

  return (

    <section className="arena-panel">

      <div className="arena-heading">
        <span>MODULE 05 / MODEL ARENA</span>
        <Swords size={30} />
      </div>

      <h2>One prompt. Different minds<span>.</span></h2>

      <p className="arena-muted">
        Compare available models using identical
        instructions and a common hybrid evaluation rubric.
      </p>

      <label className="arena-label">
        SHARED PROMPT
      </label>

      <textarea
        value={prompt}
        disabled={loading}
        onChange={e => onPromptChange(e.target.value)}
        placeholder="Enter a prompt..."
        rows={5}
      />

      <label className="arena-label">
        EXPECTED RESULT
      </label>

      <textarea
        value={expected}
        disabled={loading}
        onChange={e => setExpected(e.target.value)}
        placeholder="Describe what a successful response should contain..."
        rows={3}
      />

      <div className="arena-select-heading">
        <span>SELECT COMPETING MODELS</span>
        <strong>{selected.length} / 3</strong>
      </div>

      <div className="arena-models">

        {models.map(model => (

          <button
            key={model}
            disabled={loading}
            aria-pressed={selected.includes(model)}
            className={
              selected.includes(model)
                ? "arena-model selected"
                : "arena-model"
            }
            onClick={() => toggleModel(model)}
          >
            <Cpu size={19} />
            <span>{model}</span>
          </button>

        ))}

      </div>

      <p className="arena-muted">
        Evaluation model: {judgeModel || "Unavailable"}
      </p>

      <button
        className="arena-run"
        disabled={!canRun}
        onClick={compare}
      >
        <Swords size={20} />
        {loading
          ? "RUNNING COMPARATIVE EXPERIMENT..."
          : "RUN MODEL ARENA"}
      </button>

      {loading && (
        <div className="arena-loading">
          <Activity size={20} />
          Generating and evaluating responses...
        </div>
      )}

      {error && (
        <p className="arena-error" role="alert">
          {error}
        </p>
      )}

      {report && (

        <div className="arena-results">

          <div className="arena-verdict">

            <small>COMPARATIVE EXPERIMENT / COMPLETE</small>

            <h3>
              {report.winner
                ? "Highest observed score."
                : "No unique winner."}
            </h3>

            <strong>
              {report.winner || "Tie or insufficient results"}
            </strong>

            <p>{report.limitations}</p>

            <details>
              <summary>Evaluated prompt</summary>
              <p>{report.prompt}</p>
            </details>

          </div>

          
      <AnimatedChart
        title="Model performance ranking"
        color="#00ffcc"
        max={100}
        unit="/100"
        data={report.results.map(item => ({
          label: item.model,
          value: item.average_score
        }))}
      />

      <AnimatedChart
        title="Generation latency"
        color="#ffc247"
        unit="s"
        data={report.results.map(item => ({
          label: item.model,
          value: item.latency_seconds
        }))}
      />

      <AnimatedChart
        title="Output token consumption"
        color="#bd9aff"
        data={report.results.map(item => ({
          label: item.model,
          value: item.output_tokens
        }))}
      />
    
<div className="arena-result-grid">

            {report.results.map(item => (

              <article
                className="arena-result"
                key={item.id}
              >

                <small>MODEL SPECIMEN</small>

                <h3>{item.model}</h3>

                <div className="arena-score">
                  {item.average_score.toFixed(2)}
                  <span>/100</span>
                </div>

                <div className="arena-track">
                  <i style={{
                    width: `${item.average_score}%`
                  }} />
                </div>

                <div className="arena-stat">
                  <Timer size={16} />
                  <span>Generation latency</span>
                  <strong>{item.latency_seconds}s</strong>
                </div>

                <div className="arena-stat">
                  <span>Input tokens</span>
                  <strong>{item.input_tokens ?? "N/A"}</strong>
                </div>

                <div className="arena-stat">
                  <span>Output tokens</span>
                  <strong>{item.output_tokens ?? "N/A"}</strong>
                </div>

                <div className="arena-stat">
                  <span>Total reported tokens</span>
                  <strong>{item.total_tokens ?? "N/A"}</strong>
                </div>

                <details className="arena-response">
                  <summary>Inspect actual response</summary>
                  <p>{item.outputs[0]?.output}</p>
                </details>

                <HybridEvidence
                  validation={item.outputs[0]?.validation}
                  aiScore={item.outputs[0]?.ai_score}
                  semanticScore={item.outputs[0]?.semantic_score}
                  hybridScore={item.outputs[0]?.hybrid_score}
                />

                <p className="arena-muted">
                  {item.outputs[0]?.evaluation?.explanation}
                </p>

              </article>

            ))}

          </div>

          {report.failures.map(item => (

            <div className="arena-error" key={item.model}>
              {item.model}: {item.message}
              {" "}({item.error_code})
            </div>

          ))}

          <button
            className="arena-export"
            onClick={exportReport}
          >
            <Download size={17} />
            Export comparative evidence
          </button>

        </div>

      )}

    </section>

  );
}
