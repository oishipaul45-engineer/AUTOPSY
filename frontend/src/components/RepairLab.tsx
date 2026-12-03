import { apiFetch } from "../services/researchAccess";
import { useState } from "react";
import { ShieldCheck, Activity, Download } from "lucide-react";
import AnimatedChart from "./AnimatedChart";
import "./RepairLab.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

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

interface GuardReport {
  mechanical_pass: boolean;
  accepted_repair: boolean;
  recommendation: {
    decision: string;
    reason: string;
  };
  recommended_output: string;
  local_assessment: {
    risk: string;
    lexical_preservation_index: number;
    warnings: {
      type: string;
      message: string;
      severity: string;
    }[];
  };
  contextual_assessment: {
    status: string;
    contextual_assessment: {
      verdict: string;
      meaning_preservation: number;
      factual_consistency: number;
      information_retention: number;
      task_alignment: number;
      explanation: string;
      issues: {
        category: string;
        severity: string;
        explanation: string;
      }[];
    } | null;
  } | null;
  metrics: {
    repair_calls: number;
    semantic_calls: number;
    observed_total_tokens: number | null;
    complete_token_accounting: boolean;
  };
}

interface Report {
  engine?: string;
  selected_strategy?: string;
  initial_strategy?: string;
  guard?: GuardReport;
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
  unresolved: "UNRESOLVED CONSTRAINTS",
  cloud_approval_required: "CLOUD APPROVAL REQUIRED",
  provider_failure: "PROVIDER UNAVAILABLE"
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
  const [evaluate, setEvaluate] = useState(false);

  const [mode, setMode] = useState<
    "standard" | "adaptive" | "guarded"
  >("guarded");

  const [allowCloud, setAllowCloud] = useState(false);

  const [allowSemanticCloud, setAllowSemanticCloud] =
    useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  async function run() {

    setLoading(true);
    setError("");
    setReport(null);

    try {

      const response = await apiFetch(
        `${API}/api/repair/${
          mode === "standard" ? "run" : "advanced"
        }`,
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
            evaluate_quality:
              mode === "standard" && evaluate,

            ...(mode !== "standard" ? {
              mode,
              allow_repair_cloud: allowCloud,
              allow_semantic_cloud:
                mode === "guarded" && allowSemanticCloud
            } : {})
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
    (mode !== "standard" || allowCloud) &&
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
          MODULE 09 / ACRE REPAIR INTELLIGENCE
        </small>

        <ShieldCheck size={30} />

      </div>

      <h2>Failure is not final.</h2>

      <p>
        Detect measurable violations, generate targeted
        corrections and verify the resulting response.
      </p>

      <div className="acre-mode-selector">

        {(["standard", "adaptive", "guarded"] as const)
          .map(option => (

            <button
              key={option}
              type="button"
              disabled={loading}
              className={mode === option ? "active" : ""}
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option);
                setReport(null);
                setAllowCloud(false);
                setAllowSemanticCloud(false);
                setEvaluate(false);
              }}
            >
              <strong>{option.toUpperCase()}</strong>

              <small>
                {option === "standard"
                  ? "Original ACRE"
                  : option === "adaptive"
                    ? "Intelligent routing"
                    : "Semantic protection"}
              </small>

            </button>

          ))}

      </div>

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
          checked={allowCloud}
          disabled={loading}
          onChange={e => setAllowCloud(e.target.checked)}
        />

        Allow cloud-assisted repair.

      </label>

      {mode === "standard" && (

        <label className="acre-option">

          <input
            type="checkbox"
            checked={evaluate}
            disabled={loading}
            onChange={e => setEvaluate(e.target.checked)}
          />

          Evaluate quality before and after repair.

        </label>

      )}

      {mode === "guarded" && (

        <label className="acre-option">

          <input
            type="checkbox"
            checked={allowSemanticCloud}
            disabled={loading}
            onChange={e =>
              setAllowSemanticCloud(e.target.checked)
            }
          />

          Allow contextual semantic evaluation.
          Original and repaired responses may be sent
          to the configured AI provider.

        </label>

      )}

      <p>
        Maximum planned model requests:
        {" "}
        {(allowCloud ? attempts : 0) +
          Number(mode === "standard" && allowCloud && evaluate) +
          Number(mode === "guarded" && allowCloud && allowSemanticCloud)}
      </p>

      <p>
        Advanced requests currently use the authenticated
        experiment endpoint, including local-only runs.
      </p>

      <button
        className="acre-run"
        disabled={!ready}
        onClick={run}
      >

        <Activity size={19} />

        {loading
          ? "REPAIR AND VALIDATION IN PROGRESS..."
          : "INITIATE REPAIR INVESTIGATION"}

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

          {report.selected_strategy && (

            <div className="acre-source">

              <small>ADAPTIVE STRATEGY</small>

              <strong>
                {report.selected_strategy.toUpperCase()}
              </strong>

              <p>
                Initial routing:
                {" "}{report.initial_strategy}
              </p>

            </div>

          )}

          {report.guard && (

            <div className={
              `acre-guard ${
                report.guard.accepted_repair
                  ? "accepted"
                  : "review"
              }`
            }>

              <small>SEMANTIC GUARD / FINAL DECISION</small>

              <h3>
                {report.guard.recommendation.decision
                  .replaceAll("_", " ").toUpperCase()}
              </h3>

              <p>{report.guard.recommendation.reason}</p>

              <div className="acre-guard-grid">

                <div>
                  <small>MECHANICAL VERIFICATION</small>
                  <strong>
                    {report.guard.mechanical_pass
                      ? "PASS" : "FAIL"}
                  </strong>
                </div>

                <div>
                  <small>LOCAL SEMANTIC RISK</small>
                  <strong>
                    {report.guard.local_assessment.risk
                      .toUpperCase()}
                  </strong>
                </div>

                <div>
                  <small>LEXICAL PRESERVATION</small>
                  <strong>
                    {report.guard.local_assessment
                      .lexical_preservation_index}/100
                  </strong>
                </div>

                <div>
                  <small>TOTAL OBSERVED TOKENS</small>
                  <strong>
                    {report.guard.metrics
                      .observed_total_tokens ?? "N/A"}
                  </strong>
                </div>

              </div>

              {!report.guard.metrics.complete_token_accounting && (
                <p className="acre-error">
                  Token accounting is incomplete.
                </p>
              )}

              {report.guard.contextual_assessment
                ?.contextual_assessment && (

                <div className="acre-contextual">

                  <small>MODEL-ASSISTED SEMANTIC ASSESSMENT</small>

                  <h3>
                    {report.guard.contextual_assessment
                      .contextual_assessment.verdict
                      .replaceAll("_", " ").toUpperCase()}
                  </h3>

                  <AnimatedChart
                    title="Semantic preservation profile"
                    color="#bd9aff"
                    max={100}
                    unit="/100"
                    vertical
                    data={[
                      {
                        label: "Meaning",
                        value: report.guard.contextual_assessment
                          .contextual_assessment.meaning_preservation
                      },
                      {
                        label: "Information",
                        value: report.guard.contextual_assessment
                          .contextual_assessment.information_retention
                      },
                      {
                        label: "Factual consistency",
                        value: report.guard.contextual_assessment
                          .contextual_assessment.factual_consistency
                      },
                      {
                        label: "Task alignment",
                        value: report.guard.contextual_assessment
                          .contextual_assessment.task_alignment
                      }
                    ]}
                  />

                  <p>
                    {report.guard.contextual_assessment
                      .contextual_assessment.explanation}
                  </p>

                  {report.guard.contextual_assessment
                    .contextual_assessment.issues.map(
                      (issue, index) => (

                        <p key={index} className="acre-error">
                          {issue.severity.toUpperCase()}:
                          {" "}{issue.explanation}
                        </p>

                      )
                    )}

                </div>

              )}

              {!report.guard.contextual_assessment
                ?.contextual_assessment && (
                  <p>
                    No contextual semantic verdict available.
                  </p>
              )}

              {report.guard.local_assessment.warnings.map(
                (warning, index) => (

                  <p key={index} className="acre-error">
                    {warning.message}
                  </p>

                )
              )}

              <small>RECOMMENDED OUTPUT</small>

              <pre>{report.guard.recommended_output}</pre>

              {!report.guard.accepted_repair && (
                <p>
                  Original retained. It may still violate
                  the task requirements.
                </p>
              )}

              <button
                type="button"
                className="acre-run"
                onClick={() =>
                  navigator.clipboard.writeText(
                    report.guard!.recommended_output
                  ).catch(() =>
                    setError("Clipboard unavailable. Copy the text manually.")
                  )
                }
              >
                COPY RECOMMENDED OUTPUT
              </button>

              <p>
                Semantic scores are estimates, not independent
                factual verification.
              </p>

            </div>

          )}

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
