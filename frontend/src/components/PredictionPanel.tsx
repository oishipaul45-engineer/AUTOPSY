import { apiFetch } from "../services/researchAccess";
import UncertaintyPanel from "./UncertaintyPanel";
import type { Uncertainty } from "./UncertaintyPanel";
import AnimatedChart from "./AnimatedChart";
import { useEffect, useState } from "react";
import { BrainCircuit, Cpu, ScanLine } from "lucide-react";
import "./PredictionPanel.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

interface Risk {
  label: string;
  score: number;
  threshold: number;
  flagged: boolean;
  ml_flagged?: boolean;
  rule_flagged?: boolean;
  detection_source?: string;
  evidence_state?: string;
  evidence_explanation?: string;
  evidence?: {
    label: string;
    rule: string;
    explanation: string;
    fragment: string;
  }[];
}

interface Prediction {
  uncertainty?: Uncertainty;
  model: string;
  risks: Risk[];
  disclaimer: string;
}

interface Metrics {
  model_selected: string;
  split_sizes: Record<string, number>;
  heldout_synthetic_test: {
    macro_f1: number;
    micro_f1: number;
  };
}

export default function PredictionPanel({
  prompt, onPromptChange
}: { prompt: string; onPromptChange: (value: string) => void }) {

  const [result, setResult] = useState<Prediction | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [scannedPrompt, setScannedPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch(`${API}/api/afpm/metrics`)
      .then(r => {
        if (!r.ok) throw new Error("Metrics unavailable");
        return r.json();
      })
      .then(setMetrics)
      .catch(() => setMetrics(null));
  }, []);

  async function scan() {
    if (prompt.trim().length < 3) return;

    setLoading(true);
    setError("");
    setResult(null);

    const specimen = prompt;

    try {
      const response = await apiFetch(`${API}/api/afpm/predict-v2`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: specimen }),
        signal: AbortSignal.timeout(30000)
      });

      if (!response.ok) {
        throw new Error("Local prediction unavailable.");
      }

      setResult(await response.json());
      setScannedPrompt(specimen);

    } catch (error) {
      setError(error instanceof Error
        ? error.message : "Prediction failed.");
    } finally {
      setLoading(false);
    }
  }

  const current = result && scannedPrompt === prompt;

  return (
    <section className="afpm-panel">

      <div className="afpm-top">
        <span>AFPM V2 / HYBRID PREDICTIVE INTELLIGENCE</span>
        <BrainCircuit size={28} />
      </div>

      <h2>Beyond the prediction<span>.</span></h2>

      <p className="afpm-description">
        Scan your instructions using our custom-trained
        structural risk classification model.
      </p>

      <div className="afpm-metrics">
        <div>
          <small>TRAINED MODEL</small>
          <strong>
            {metrics?.model_selected || "--"}
          </strong>
        </div>

        <div>
          <small>SYNTHETIC MACRO F1</small>
          <strong>
            {metrics
              ? `${(metrics.heldout_synthetic_test.macro_f1 * 100).toFixed(2)}%`
              : "--"}
          </strong>
        </div>

        <div>
          <small>DATASET SIZE</small>
          <strong>
            {metrics
              ? Object.values(metrics.split_sizes)
                  .reduce((a, b) => a + b, 0)
                  .toLocaleString()
              : "--"}
          </strong>
        </div>
      </div>

      <div className="afpm-specimen">
        <small>CURRENT PROMPT SPECIMEN</small>
        <textarea className="afpm-input" value={prompt} onChange={e => onPromptChange(e.target.value)} placeholder="Enter or paste your prompt here..." rows={5} />
      </div>

      <button
        className="afpm-scan"
        disabled={loading || prompt.trim().length < 3}
        onClick={scan}
      >
        <ScanLine size={19} />
        {loading ? "SCANNING..." : "SCAN PROMPT STRUCTURE"}
      </button>

      {error && <p role="alert">{error}</p>}

      {result && !current && (
        <p>Prompt changed. Scan again for updated predictions.</p>
      )}

      {current && (
        <div className="afpm-results">

          {result.uncertainty && (
            <UncertaintyPanel data={result.uncertainty} />
          )}

          <div className="afpm-v2-comparison">

            <div>
              <small>V1 / ML FLAGS</small>
              <strong>
                {result.risks.filter(r => r.ml_flagged).length}
              </strong>
            </div>

            <div>
              <small>V2 / HYBRID FLAGS</small>
              <strong>
                {result.risks.filter(r => r.flagged).length}
              </strong>
            </div>

          </div>

          <p className="afpm-v2-note">
            Original ML scores are preserved.
            Structural rules provide additional risk evidence.
            Analysis assumes a standalone prompt.
          </p>

          <h3>
            {result.risks.filter(r => r.flagged).length}
            {" / "}6 structural risk flags
          </h3>

          
      <AnimatedChart
        title="Original ML risk scores"
        color="#bd9aff"
        max={100}
        unit="%"
        vertical
        data={result!.risks.map(risk => ({
          label: risk.label.replaceAll("_", " "),
          value: risk.score * 100,
          color: risk.flagged ? "#ff6633" : "#bd9aff"
        }))}
      />
    
{result.risks.map(risk => (
            <div className="afpm-risk" key={risk.label}>

              <div className="afpm-risk-title">
                <span>{risk.label.replaceAll("_", " ")}</span>
                <strong>
                  {(risk.score * 100).toFixed(2)}%
                </strong>
              </div>

              <div className="afpm-track">
                <i style={{
                  width: `${risk.score * 100}%`,
                  background: risk.flagged
                    ? "#ff5100" : "#bd9aff"
                }} />

                <b style={{
                  left: `${risk.threshold * 100}%`
                }} />
              </div>

              <div className="afpm-v2-source">
                <span>
                  ML SCORE: {(risk.score * 100).toFixed(2)}%
                </span>

                <span>
                  SOURCE: {risk.detection_source || "NONE"}
                </span>
              </div>

              {risk.evidence_state && (
                <div className="afpm-evidence-state">
                  <strong>
                    {risk.evidence_state
                      .replaceAll("_", " ")
                      .toUpperCase()}
                  </strong>
                  <p>{risk.evidence_explanation}</p>
                </div>
              )}

              {risk.evidence?.map((item, index) => (

                <div
                  className="afpm-v2-evidence"
                  key={index}
                >

                  <small>STRUCTURAL EVIDENCE</small>

                  <p>{item.explanation}</p>

                  {item.fragment && (
                    <code>{item.fragment}</code>
                  )}

                </div>

              ))}

              <small>
                {risk.flagged ? "RISK FLAGGED" : "NOT FLAGGED"}
                {" / "}Threshold: {(risk.threshold * 100).toFixed(0)}%
              </small>

            </div>
          ))}

          <p className="afpm-disclaimer">
            {result.disclaimer}
          </p>

          <p className="afpm-disclaimer">
            No flags does not guarantee a successful prompt.
          </p>
        </div>
      )}

      <div className="afpm-footer">
        <Cpu size={17} />
        LOCAL ML INFERENCE / ZERO GEMINI CALLS
      </div>

    </section>
  );
}

