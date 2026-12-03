import { apiFetch } from "../services/researchAccess";
import OfflinePrediction from "./OfflinePrediction";
import type { LocalPrediction } from "./OfflinePrediction";
import EvidenceViewer from "./EvidenceViewer";
import { useState } from "react";
import {
  WifiOff, Braces, GitBranch,
  ShieldCheck, AlertTriangle,
  Activity, Download
} from "lucide-react";
import "./OfflineConsole.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

const scenarios = [
  {
    name: "JSON Reconstruction",
    description: "Repair invalid JSON formatting.",
    icon: Braces,
    prompt: "Return valid JSON.",
    output: '```json\n{"status":"online","version":2.0}\n```'
  },
  {
    name: "Conflicting Instructions",
    description: "Identify contradictory requirements.",
    icon: GitBranch,
    prompt: "Use exactly 20 words. Use under 10 words.",
    output: "This is a sample response."
  },
  {
    name: "Constraint Verification",
    description: "Verify a compliant response.",
    icon: ShieldCheck,
    prompt: "Use exactly 3 words.",
    output: "Intelligence requires evidence."
  },
  {
    name: "Unresolved Failure",
    description: "Recognize local repair limitations.",
    icon: AlertTriangle,
    prompt: "Use exactly 5 words.",
    output: "This response fails."
  }
];

interface Validation {
  compliance_score: number | null;
  word_count: number;
  character_count: number;
  checks: {
    instruction: string;
    passed: boolean | null;
    actual: unknown;
  }[];
}

interface Report {
  afpm?: LocalPrediction;
  mode: string;
  status: string;
  original_output: string;
  selected_output: string;
  before: Validation;
  after: Validation;
  conflicts: {message: string}[];
  structural_analysis: {
    evidence?: {
      label: string;
      rule: string;
      explanation: string;
    }[];
  };
  repair: {
    method: string;
  } | null;
  external_api_calls: number;
  external_api_tokens: number;
  elapsed_ms: number;
  limitations: string[];
}

const labels: Record<string, string> = {
  verified_local_repair: "Verified local repair",
  conflicting_constraints: "Conflicting constraints",
  already_compliant: "Already compliant",
  requires_further_repair: "Further repair required",
  no_supported_constraints: "No supported constraints"
};

export default function OfflineConsole() {

  const [selected, setSelected] = useState(0);
  const [prompt, setPrompt] = useState(scenarios[0].prompt);
  const [output, setOutput] = useState(scenarios[0].output);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function choose(index: number) {
    setSelected(index);
    setPrompt(scenarios[index].prompt);
    setOutput(scenarios[index].output);
    setReport(null);
    setError("");
  }

  async function run() {

    setLoading(true);
    setReport(null);
    setError("");

    try {
      const response = await apiFetch(
        `${API}/api/offline/diagnose`,
        {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({prompt, output}),
          signal: AbortSignal.timeout(30000)
        }
      );

      if (!response.ok) {
        throw new Error(
          `Local engine returned HTTP ${response.status}`
        );
      }

      setReport(await response.json());

    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Local engine unavailable."
      );
    } finally {
      setLoading(false);
    }
  }

  function exportReport() {

    if (!report) return;

    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify(report, null, 2)],
        {type: "application/json"}
      )
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = `autopsy-offline-${Date.now()}.json`;
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const score = (value: number | null) =>
    value === null ? "N/A" : `${value}%`;

  return (

    <main className="offline-workspace">

      <div className="offline-top">

        <div>
          <WifiOff size={16} />
          LOCAL EXECUTION ENVIRONMENT
        </div>

        <span>NO EXTERNAL AI REQUESTS</span>

      </div>

      <div className="offline-hero">

        <div>
          <small>AUTOPSY / OFFLINE CONSOLE</small>

          <h1>Intelligence,<br />uninterrupted<span>.</span></h1>

          <p>
            Diagnose, validate and reconstruct responses
            using locally executable analytical engines.
          </p>
        </div>

        <div className="offline-orbit">

          <div className="offline-ring ring-one" />
          <div className="offline-ring ring-two" />

          <img
            src={`${import.meta.env.BASE_URL}autopsy-logo.png`}
            alt="AUTOPSY"
          />

        </div>

      </div>

      <section className="offline-panel">

        <small>01 / SELECT DEMONSTRATION</small>

        <div className="offline-scenarios">

          {scenarios.map((scenario, index) => (

            <button
              key={scenario.name}
              disabled={loading}
              className={
                selected === index ? "active" : ""
              }
              onClick={() => choose(index)}
            >
              <scenario.icon size={20} />
              <strong>{scenario.name}</strong>
              <span>{scenario.description}</span>
            </button>

          ))}

        </div>

        <div className="offline-inputs">

          <label>

            ORIGINAL PROMPT

            <textarea
              value={prompt}
              disabled={loading}
              maxLength={8000}
              onChange={e => {
                setPrompt(e.target.value);
                setReport(null);
                setSelected(-1);
              }}
            />

          </label>

          <label>

            RESPONSE UNDER INVESTIGATION

            <textarea
              value={output}
              disabled={loading}
              maxLength={20000}
              onChange={e => {
                setOutput(e.target.value);
                setReport(null);
                setSelected(-1);
              }}
            />

          </label>

        </div>

        <button
          className="offline-run"
          disabled={
            loading ||
            prompt.trim().length < 3 ||
            !output.trim()
          }
          onClick={run}
        >

          <Activity size={17} />

          {loading
            ? "EXECUTING LOCAL ANALYSIS..."
            : "RUN OFFLINE DIAGNOSTICS"}

        </button>

        {error && (
          <p className="offline-error" role="alert">
            {error}
          </p>
        )}

      </section>

      {report && (

        <section className="offline-panel offline-report">

          <small>02 / MEASURED LOCAL EVIDENCE</small>

          <h2>{labels[report.status] || report.status}</h2>

          <div className="offline-metrics">

            {[
              ["External API calls", report.external_api_calls],
              ["External API tokens", report.external_api_tokens],
              ["Execution time", `${report.elapsed_ms} ms`],
              ["Checks passed", report.after.checks.filter(
                check => check.passed === true
              ).length]
            ].map(([label, value]) => (

              <div key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>

            ))}

          </div>

          <div className="offline-comparison">

            {[
              {
                label: "Original response",
                output: report.original_output,
                validation: report.before,
                color: "#ff9166"
              },
              {
                label: "Selected response",
                output: report.selected_output,
                validation: report.after,
                color: "#cbf640"
              }
            ].map(item => (

              <article key={item.label}>

                <small>{item.label}</small>

                <strong style={{color: item.color}}>
                  {score(item.validation.compliance_score)}
                </strong>

                <div className="offline-track">
                  <div style={{
                    width:
                      `${item.validation.compliance_score ?? 0}%`,
                    background: item.color
                  }} />
                </div>

                <pre>{item.output}</pre>

                {item.validation.checks.map((check, index) => (

                  <div className="offline-check" key={index}>

                    <span>{check.instruction}</span>

                    <b style={{
                      color: check.passed === true
                        ? "#cbf640"
                        : check.passed === false
                          ? "#ff9166"
                          : "#aaaaaa"
                    }}>
                      {check.passed === null
                        ? "N/A"
                        : check.passed ? "PASS" : "FAIL"}
                    </b>

                  </div>

                ))}

              </article>

            ))}

          </div>

          {report.repair && (

            <div className="offline-notice">

              <ShieldCheck size={18} />

              Local repair method: {report.repair.method}

            </div>

          )}

          {report.conflicts.map((conflict, index) => (

            <p className="offline-error" key={index}>
              {conflict.message}
            </p>

          ))}

          <h3>Structural evidence</h3>

          {(report.structural_analysis.evidence ?? []).length === 0
            && <p>No structural rule triggered.</p>}

          {(report.structural_analysis.evidence ?? []).map(
            (item, index) => (

              <article className="offline-evidence" key={index}>

                <small>{item.label}</small>
                <strong>{item.rule}</strong>
                <p>{item.explanation}</p>

              </article>

            )
          )}

          <details>

            <summary>Scientific limitations</summary>

            {report.limitations.map(item => (
              <p key={item}>{item}</p>
            ))}

          </details>

          <button
            className="offline-run"
            onClick={exportReport}
          >
            <Download size={16} />
            EXPORT LOCAL EVIDENCE
          </button>

        </section>

      )}

    {report?.afpm && (
        <OfflinePrediction result={report.afpm} />
      )}

      <EvidenceViewer />

    </main>

  );
}
