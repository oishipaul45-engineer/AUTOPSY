import { apiFetch } from "../services/researchAccess";
import { useState } from "react";
import { ShieldCheck, Activity, Download } from "lucide-react";
import AnimatedChart from "./AnimatedChart";
import "./RepairLab.css";

const API = import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:8002";

interface Check {
  instruction: string;
  actual: string | number | null;
  passed: boolean | null;
  applicable: boolean;
}

interface Candidate {
  method?: string;
  id: string;
  output: string;
  attempt?: number;
  total_tokens?: number | null;
  latency_seconds?: number;
  duplicate?: boolean;
  validation: {
    word_count: number;
    character_count: number;
    compliance_score: number | null;
    passed_checks: number;
    total_checks: number;
    checks: Check[];
    truncated: boolean;
  };
}

interface Report {
  repair_source?: string;
  id: string;
  status: string;
  model: string;
  original: Candidate;
  selected: Candidate;
  attempts: Candidate[];
  conflicts: {
    message: string;
  }[];
  quality: {
    before_hybrid: number;
    after_hybrid: number;
    before_semantic: number;
    after_semantic: number;
    hybrid_difference: number;
    semantic_difference: number;
  } | null;
  quality_error: string | null;
  metrics: {
    repair_calls: number;
    local_repairs?: number;
    evaluation_calls: number;
    observed_repair_tokens: number | null;
    elapsed_seconds: number;
  };
  failures: {
    attempt: number;
    error_type: string;
    error_code: string;
  }[];
  limitations: string[];
}

const STATUS: Record<string, string> = {
  verified_repair: "SUPPORTED CONSTRAINTS VERIFIED",
  already_compliant: "ORIGINAL ALREADY COMPLIANT",
  conflicting_constraints: "CONFLICTING REQUIREMENTS",
  no_supported_constraints: "NO SUPPORTED CHECKS",
  unresolved: "UNRESOLVED CONSTRAINTS"
};

export default function RepairLab({
  prompt,
  onPromptChange
}: {
  prompt: string;
  onPromptChange: (value: string) => void;
}) {

  const [expected, setExpected] = useState("");
  const [output, setOutput] = useState("");
  const [attempts, setAttempts] = useState(2);
  const [evaluate, setEvaluate] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  async function run() {

    setLoading(true);
    setError("");
    setReport(null);

    try {

      const response = await apiFetch(
        `${API}/api/repair/run`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prompt,
            expected_result: expected,
            original_output: output,
            max_attempts: attempts,
            evaluate_quality: evaluate
          }),
          signal: AbortSignal.timeout(600000)
        }
      );

      const data = await response.json();

      if (!response.ok) {

        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Repair failed."
        );
      }

      setReport(data);

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : "Repair failed."
      );

    } finally {

      setLoading(false);
    }
  }

  function download() {

    if (!report) return;

    const blob = new Blob(
      [JSON.stringify(report, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `autopsy-repair-${report.id}.json`;
    link.click();

    setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );
  }

  const ready =
    !loading &&
    prompt.trim().length >= 3 &&
    expected.trim().length >= 3 &&
    output.trim().length > 0;

  const verified = report &&
    (
      report.status === "verified_repair" ||
      report.status === "already_compliant"
    );

  return (

    <section className="acre-panel">

      <div className="acre-heading">

        <small>
          MODULE 09 / ACRE V2 LOCAL-FIRST REPAIR
        </small>

        <ShieldCheck size={30} />

      </div>

      <h2>Failure is not final.</h2>

      <p>
        Detect measurable violations, generate targeted
        corrections and verify the resulting response.
      </p>

      <label>ORIGINAL TASK</label>

      <textarea
        value={prompt}
        rows={5}
        disabled={loading}
        onChange={e => onPromptChange(e.target.value)}
      />

      <label>EXPECTED RESULT</label>

      <textarea
        value={expected}
        rows={3}
        disabled={loading}
        onChange={e => setExpected(e.target.value)}
      />

      <label>FAILED AI RESPONSE</label>

      <textarea
        value={output}
        rows={6}
        disabled={loading}
        onChange={e => setOutput(e.target.value)}
      />

      <div className="acre-input-count">

        <span>
          {output.trim()
            ? output.trim().split(/\s+/u).length
            : 0} estimated words
        </span>

        <span>
          {Array.from(output).length} characters
        </span>

      </div>

      <div className="acre-controls">

        <label>MAXIMUM REPAIR ATTEMPTS</label>

        {[1, 2, 3].map(n => (

          <button
            key={n}
            disabled={loading}
            className={n === attempts ? "active" : ""}
            onClick={() => setAttempts(n)}
          >
            {n}
          </button>

        ))}

      </div>

      <label className="acre-option">

        <input
          type="checkbox"
          checked={evaluate}
          disabled={loading}
          onChange={e => setEvaluate(e.target.checked)}
        />

        Evaluate semantic quality before and after repair.

      </label>

      <p>
        Maximum planned API requests:
        {" "}{attempts + Number(evaluate)}
      </p>

      <button
        className="acre-run"
        disabled={!ready}
        onClick={run}
      >

        <Activity size={19} />

        {loading
          ? "REPAIR AND VALIDATION IN PROGRESS..."
          : "INITIATE ADAPTIVE REPAIR"}

      </button>

      {loading && (

        <div className="acre-loading">
          <i />
        </div>

      )}

      {error && (
        <p role="alert" className="acre-error">
          {error}
        </p>
      )}

      {report && (

        <div className="acre-report">

          <div className={
            `acre-status ${verified ? "verified" : ""}`
          }>

            <small>
              {report.repair_source === "local"
                ? "PYTHON / LOCAL REPAIR"
                : report.model}
            </small>

            <h3>
              {STATUS[report.status] || report.status}
            </h3>

            <p>
              Verification applies to supported mechanical
              constraints, not complete factual correctness.
            </p>

          </div>

          {report.conflicts.map((conflict, index) => (

            <p key={index} className="acre-error">
              {conflict.message}
            </p>

          ))}

          <div className="acre-source">

            <small>EXECUTION STRATEGY</small>

            <strong>
              {report.repair_source === "local"
                ? "LOCAL DETERMINISTIC REPAIR"
                : report.repair_source === "model"
                  ? "AI-ASSISTED REPAIR"
                  : "ORIGINAL RESPONSE RETAINED"}
            </strong>

            {report.selected.method && (
              <p>
                Transformation:
                {" "}{report.selected.method.replaceAll("_", " ")}
              </p>
            )}

            {report.repair_source === "local" && (
              <p>
                No generation API calls were required.
                Optional quality evaluation is counted separately.
              </p>
            )}

          </div>

          <div className="acre-comparison">

            {[report.original, report.selected].map(
              (candidate, index) => (

                <div key={index}>

                  <small>
                    {index === 0
                      ? "ORIGINAL RESPONSE"
                      : "SELECTED RESPONSE"}
                  </small>

                  <strong style={{
                    color: index === 0
                      ? "#ff9166"
                      : verified ? "#00ffcc" : "#ffc247"
                  }}>

                    {candidate.validation.compliance_score
                      === null
                      ? "N/A"
                      : `${candidate.validation.compliance_score}%`}

                  </strong>

                  <p>
                    {candidate.validation.passed_checks}
                    {" / "}
                    {candidate.validation.total_checks}
                    {" checks passed"}
                  </p>

                  <p>
                    {candidate.validation.word_count} words
                    {" / "}
                    {candidate.validation.character_count} characters
                  </p>

                </div>

              )
            )}

          </div>

          <AnimatedChart
            title="Constraint compliance trajectory"
            color="#00ffcc"
            max={100}
            unit="%"
            vertical
            data={[
              {
                label: "Original",
                value: report.original.validation.compliance_score,
                color: "#ff9166"
              },
              ...report.attempts.map(candidate => ({
                label: candidate.attempt === 0
                  ? "Local repair"
                  : `Attempt ${candidate.attempt}`,
                value: candidate.validation.compliance_score,
                color: "#00ffcc"
              }))
            ]}
          />

          <div className="acre-output-grid">

            <div>

              <small>BEFORE REPAIR</small>

              <pre>{report.original.output}</pre>

            </div>

            <div>

              <small>SELECTED CANDIDATE</small>

              <pre>{report.selected.output}</pre>

            </div>

          </div>

          <h3>Constraint verification</h3>

          {report.selected.validation.checks.map(
            (check, index) => (

              <div
                key={index}
                className="acre-check"
              >

                <span>{check.instruction}</span>

                <span>
                  Actual: {String(check.actual)}
                </span>

                <strong style={{
                  color: check.passed === true
                    ? "#00ffcc" : "#ff9166"
                }}>
                  {!check.applicable
                    ? "NOT APPLICABLE"
                    : check.passed
                      ? "PASS"
                      : "FAIL"}
                </strong>

              </div>

            )
          )}

          {!!report.attempts.length && (

            <>

              <h3>Repair execution trace</h3>

              {report.attempts.map(candidate => (

                <details key={candidate.id}>

                  <summary>
                    {candidate.id}
                    {" / "}
                    {candidate.validation.word_count} words
                    {" / "}
                    {candidate.validation.compliance_score ?? "N/A"}%
                  </summary>

                  <p>
                    Tokens: {candidate.total_tokens ?? "N/A"}
                    {" / "}
                    {candidate.latency_seconds} seconds
                    {candidate.duplicate
                      ? " / Duplicate response"
                      : ""}
                  </p>

                  <pre>{candidate.output}</pre>

                </details>

              ))}

            </>

          )}

          {report.quality && (

            <>

              <AnimatedChart
                title="Before and after quality evaluation"
                color="#bd9aff"
                max={100}
                unit="/100"
                vertical
                data={[
                  {
                    label: "Before hybrid",
                    value: report.quality.before_hybrid,
                    color: "#ff9166"
                  },
                  {
                    label: "After hybrid",
                    value: report.quality.after_hybrid,
                    color: "#00ffcc"
                  },
                  {
                    label: "Before semantic",
                    value: report.quality.before_semantic,
                    color: "#bd9aff"
                  },
                  {
                    label: "After semantic",
                    value: report.quality.after_semantic,
                    color: "#cbf640"
                  }
                ]}
              />

              <p>
                Semantic score change:
                {" "}{report.quality.semantic_difference} points.
                AI-assisted estimate, not independent verification.
              </p>

              {report.quality.semantic_difference < 0 && (

                <p className="acre-error">
                  Warning: measured constraint improvement
                  may have reduced semantic quality.
                </p>

              )}

            </>

          )}

          {report.quality_error && (
            <p className="acre-error">
              Quality evaluation unavailable.
            </p>
          )}

          <div className="acre-metrics">

            <div>
              <small>LOCAL REPAIRS</small>
              <strong>
                {report.metrics.local_repairs ?? 0}
              </strong>
            </div>

            <div>
              <small>REPAIR CALLS</small>
              <strong>
                {report.metrics.repair_calls}
              </strong>
            </div>

            <div>
              <small>OBSERVED REPAIR TOKENS</small>
              <strong>
                {report.metrics.observed_repair_tokens ?? "N/A"}
              </strong>
            </div>

            <div>
              <small>TOTAL ELAPSED TIME</small>
              <strong>
                {report.metrics.elapsed_seconds}s
              </strong>
            </div>

          </div>

          <p>
            Evaluation calls:
            {" "}{report.metrics.evaluation_calls}.
            Token totals exclude evaluator and failed requests.
          </p>

          {report.failures.map(failure => (

            <p
              key={failure.attempt}
              className="acre-error"
            >
              Attempt {failure.attempt} failed:
              {" "}{failure.error_type}
              {" / "}{failure.error_code}
            </p>

          ))}

          <details>

            <summary>Scientific limitations</summary>

            {report.limitations.map(item => (
              <p key={item}>{item}</p>
            ))}

          </details>

          <button
            className="acre-run"
            onClick={download}
          >

            <Download size={17} />

            EXPORT COMPLETE REPAIR REPORT

          </button>

        </div>

      )}

    </section>
  );
}
