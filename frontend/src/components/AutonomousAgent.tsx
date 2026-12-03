import { useEffect, useState } from "react";
import { Activity, ArrowRight, Check, CircleAlert, LockKeyhole, ScanLine, ShieldCheck, Sparkles } from "lucide-react";
import { apiFetch } from "../services/researchAccess";
import "./AutonomousAgent.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));
type Input = { prompt: string; failed_output: string; expected_result: string };
type Check = {instruction: string; actual: string | number | null; passed: boolean | null; applicable: boolean};
type Stage = {stage: string; status: string; detail: string};
type SemanticReflection = {

  assessment: {
    risk: string;
    lexical_preservation_index: number;
    warnings: {
      type: string;
      severity: string;
      message: string;
    }[];
  };

  recommendation: {
    decision: string;
    reason: string;
  };

  mechanical_pass: boolean;
  accepted_repair: boolean;
  candidate_output: string;
  recommended_output: string;
  contextual_status: string;

  contextual?: {
    status: string;
    contextual_assessment?: {
      verdict: string;
      meaning_preservation: number;
      information_retention: number;
      factual_consistency: number;
      task_alignment: number;
      explanation: string;
      issues: {
        category: string;
        severity: string;
        explanation: string;
      }[];
    } | null;
  } | null;
  external_calls: number;
  observed_tokens: number;
};

type Report = {

  version?: string;

  semantic_recovery?: {

    engine: string;

    status: string;

    eligible: boolean;

    accepted: boolean;

    previous_candidate: string;

    recommended_output: string;

    recovered_candidate?: {

      output: string;

      validation: {
        compliance_score: number | null;
        passed_checks: number;
        total_checks: number;
      };

    } | null;

    recommendation: {
      decision: string;
      reason: string;
    };

    metrics: {
      recovery_calls: number;
      semantic_calls: number;
      observed_tokens: number | null;
      complete_token_accounting: boolean;
      elapsed_seconds: number;
    };

  } | null;

  adaptive_attempts?: {
    attempt: number;
    strategy: string;
    output: string;
    total_tokens?: number | null;
    validation: {
      passed_checks: number;
      total_checks: number;
    };
  }[];

  adaptive_strategy?: string;

  semantic_reflection?: SemanticReflection | null;

  status: string; inputs: Input; plan: Stage[]; conflicts: {message: string}[];
  verified_findings: Check[]; cloud_eligible: boolean; recommendation: string; plan_id?: string; plan_status?: string;
  local_elapsed_ms: number; hypotheses: string[]; unresolved_failures: Check[];
  validation_before: {checks: Check[]}; validation_after: {checks: Check[]};
  local_repair: {output: string; method: string} | null;
  cloud_result?: {candidate?: {output: string}; verified_mechanically?: boolean; message?: string};
  budget: {max_external_calls: number; calls_attempted: number | null; input_tokens: number | null; output_tokens: number | null; total_tokens: number | null; latency_ms?: number | null};
  afpm: {status: string; message?: string; prediction?: {risks?: {label: string; flagged: boolean; score: number}[]}};
  uncertainty: unknown; limitations: string[];
};

async function call<T>(path: string, body: object): Promise<T> {
  const response = await apiFetch(`${API}${path}`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Unable to complete the request.");
  return data as T;
}

const initial: Input = {prompt: "", failed_output: "", expected_result: ""};
const readable = (text: string) => text.replaceAll("_", " ");

export default function AutonomousAgent() {
  const [input, setInput] = useState<Input>(initial);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState<"local" | "plan" | "cloud" | null>(null);
  const [error, setError] = useState("");

  const [allowFallback, setAllowFallback] = useState(false);

  const [allowContextual, setAllowContextual] = useState(false);

  const [allowRecovery, setAllowRecovery] = useState(false);

  const approvedBudget =
    1
    + Number(allowFallback)
    + Number(allowContextual)
    + 2 * Number(allowContextual && allowRecovery);
  useEffect(() => {
    const clear = (event: Event) => {
      if (!(event as CustomEvent).detail) { setReport(null); setInput(initial); }
    };
    window.addEventListener("autopsy-account", clear);
    return () => window.removeEventListener("autopsy-account", clear);
  }, []);
  function change(field: keyof Input, value: string) {
    setInput(previous => ({...previous, [field]: value}));
    setReport(null); setError("");
    setAllowFallback(false);
    setAllowContextual(false);
    setAllowRecovery(false);
  }
  async function investigate(event: React.FormEvent) {
    event.preventDefault(); setBusy("local"); setError(""); setReport(null);
    try { setReport(await call<Report>("/api/offline/afa", input)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Local investigation failed."); }
    finally { setBusy(null); }
  }
  async function prepare() {
    setBusy("plan"); setError("");
    try { setReport(await call<Report>("/api/afa/plans", input)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not prepare a cloud plan."); }
    finally { setBusy(null); }
  }
  async function approve() {
    if (!report?.plan_id || report.plan_status !== "awaiting_approval") return;
    setBusy("cloud"); setError("");
    try { setReport(await call<Report>(`/api/afa/plans/${encodeURIComponent(report.plan_id)}/execute`, {
      approved: true,
      allow_fallback: allowFallback,
      allow_contextual: allowContextual,
      allow_recovery: allowContextual && allowRecovery
    })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Cloud experiment failed."); }
    finally { setBusy(null); }
  }
  const risks = report?.afpm.prediction?.risks?.filter(risk => risk.flagged) || [];
  const output = report?.cloud_result?.candidate?.output ?? report?.local_repair?.output;
  function download() {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type: "application/json"}));
    const link = document.createElement("a"); link.href = url; link.download = "autopsy-forensic-report.json"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <main className="afa-workspace">
    <div className="afa-top"><span><span className="afa-pulse" /> AUTOPSY / AUTONOMOUS FORENSIC AGENT</span><span>V4.0 / SEMANTIC RECOVERY</span></div>
    <header className="afa-hero"><div><div className="afa-eyebrow"><ScanLine size={14} /> A MORE DELIBERATE INVESTIGATION</div><h1>Follow the<br /><em>evidence.</em></h1><p>One investigation, from deterministic diagnosis to adaptive repair and semantic reflection. Every external experiment waits for your approval.</p></div><div className="afa-emblem" aria-hidden="true"><div className="afa-ring" /><div className="afa-ring afa-ring-inner" /><img src="/autopsy-monogram.svg" alt="" /></div></header>
    <div className="afa-layout"><section className="afa-intake"><div className="afa-section-title"><span>01 / THE SPECIMEN</span><ScanLine size={16} /></div><h2>Begin locally.</h2><p>Your first investigation runs on this server without external model calls.</p>
      <form onSubmit={event => void investigate(event)}>
        <label htmlFor="afa-prompt">ORIGINAL PROMPT <span>01</span></label><textarea id="afa-prompt" required minLength={3} maxLength={8000} rows={5} value={input.prompt} onChange={e => change("prompt", e.target.value)} placeholder="The instruction you gave the model" disabled={!!busy} />
        <label htmlFor="afa-output">FAILED OUTPUT <span>02</span></label><textarea id="afa-output" required maxLength={20000} rows={5} value={input.failed_output} onChange={e => change("failed_output", e.target.value)} placeholder="The response that missed the mark" disabled={!!busy} />
        <label htmlFor="afa-expected">EXPECTED RESULT <span>03</span></label><textarea id="afa-expected" required minLength={3} maxLength={6000} rows={4} value={input.expected_result} onChange={e => change("expected_result", e.target.value)} placeholder="What should the response have done?" disabled={!!busy} />
        <button className="afa-primary" disabled={!!busy} type="submit">{busy === "local" ? "INVESTIGATING LOCALLY..." : "RUN LOCAL INVESTIGATION"}<ArrowRight size={17} /></button>
      </form><div className="afa-privacy"><ShieldCheck size={17} /><span>Local analysis makes zero external API calls.</span></div>
    </section>
    <section className="afa-results" aria-live="polite"><div className="afa-section-title"><span>02 / INVESTIGATION TRACE</span><Activity size={16} /></div>
      {!report ? <div className="afa-empty"><div className="afa-empty-icon"><Sparkles size={28} /></div><small>AWAITING SPECIMEN</small><h2>Every finding<br />has a trail.</h2><p>Run an investigation to see the evidence, uncertainty, and next steps here.</p><div className="afa-empty-lines"><i /><i /><i /></div></div> : <>
        <div className="afa-result-heading"><div><small>INVESTIGATION / LOCAL FIRST</small><h2>{readable(report.status)}<span>.</span></h2></div><span className="afa-status">{report.local_elapsed_ms.toFixed(0)} MS LOCAL</span></div>
        <p className="afa-recommendation">{report.recommendation}</p>

        {report.adaptive_strategy && (

          <div className="afa-adaptive-strategy">

            <div className="afa-strategy-heading">

              <small>ADAPTIVE EXECUTION STRATEGY</small>

              <strong>
                {report.adaptive_strategy.toUpperCase()}
              </strong>

            </div>

            <div className="afa-strategy-options">

              {["local", "lite", "full", "blocked", "semantic_recovery"].map(
                strategy => (

                  <div
                    key={strategy}
                    className={
                      `afa-strategy-option ${
                        report.adaptive_strategy === strategy
                          ? "selected" : ""
                      } ${
                        strategy === "blocked"
                          ? "blocked" : ""
                      }`
                    }
                  >

                    <span>
                      {strategy === "semantic_recovery" ? "SAR" : strategy.toUpperCase()}
                    </span>

                    <small>
                      {strategy === "local"
                        ? "Deterministic"
                        : strategy === "lite"
                          ? "Targeted"
                          : strategy === "full"
                            ? "Comprehensive"
                            : strategy === "semantic_recovery" ? "Meaning recovery" : "Contradiction"}
                    </small>

                  </div>

                )
              )}

            </div>

            <p>
              Strategy selection is rule-based.
              This agent permits up to five explicitly approved
              external model requests per plan.
            </p>

          </div>

        )}
        <div className="afa-timeline">{report.plan.map((stage, index) => <div className="afa-step" key={stage.stage} style={{animationDelay: `${index * 90}ms`}}><div className="afa-step-marker">{stage.status === "completed" || stage.status === "available" ? <Check size={12} /> : <span />}</div><div><div className="afa-step-title"><strong>{stage.stage}</strong><small>{readable(stage.status)}</small></div><p>{stage.detail}</p></div></div>)}</div>
        {report.conflicts.length > 0 && <div className="afa-warning"><CircleAlert size={18} /><div><strong>Contradictory requirements</strong>{report.conflicts.map((c, i) => <p key={i}>{c.message}</p>)}</div></div>}
        <div className="afa-evidence"><h3>Measured checks <span>{report.validation_before.checks.length}</span></h3>{report.validation_before.checks.length ? report.validation_before.checks.map((check, index) => <div className="afa-check" key={index}><span className={check.passed === true ? "pass" : "fail"}>{check.passed === null ? "—" : check.passed ? "PASS" : "FAIL"}</span><div><strong>{check.instruction}</strong><small>Observed: {String(check.actual ?? "unavailable")}</small></div></div>) : <p>No supported mechanical constraints were extracted.</p>}</div>
        <div className="afa-evidence"><h3>Verified findings & unresolved failures</h3>
          <p>{report.verified_findings.length} supported check(s) pass in the selected output. {report.unresolved_failures.length} check(s) remain unresolved.</p>
          {report.unresolved_failures.map((check, index) => <div className="afa-check" key={index}><span className="fail">OPEN</span><div><strong>{check.instruction}</strong><small>Observed: {String(check.actual ?? "not applicable")}</small></div></div>)}
        </div>
        <div className="afa-evidence"><h3>Hypotheses & uncertainty</h3>{report.hypotheses.length ? report.hypotheses.map((h, i) => <p key={i}>{h}</p>) : <p>No structural rule findings. This does not establish correctness.</p>}<p>AFPM V2: {report.afpm.status}{risks.length ? ` · ${risks.length} flagged risk(s)` : ""}. {report.afpm.status !== "available" ? "Local model unavailable." : "Scores are not calibrated probabilities."}</p>{report.uncertainty != null && <details><summary>View uncertainty analysis</summary><pre>{JSON.stringify(report.uncertainty, null, 2)}</pre></details>}</div>
        {output && <div className="afa-evidence"><h3>{report.cloud_result ? "Cloud repair candidate" : "Verified local repair"}</h3><pre>{output}</pre><p>{report.cloud_result ? (report.cloud_result.verified_mechanically ? "Passes extracted mechanical checks. Meaning and facts remain unverified." : "The candidate did not pass all supported checks.") : "Passes extracted mechanical checks. Meaning and facts remain unverified."}</p></div>}
        {report.semantic_reflection && (

          <div className="afa-semantic-panel">

            <div className="afa-section-title">

              <span>SEMANTIC REFLECTION</span>

              <ShieldCheck size={18} />

            </div>

            <h3>
              {readable(
                report.semantic_reflection
                  .recommendation.decision
              ).toUpperCase()}
            </h3>

            <p>
              {report.semantic_reflection
                .recommendation.reason}
            </p>

            <div className="afa-semantic-metrics">

              <div>

                <small>MECHANICAL STATUS</small>

                <strong>
                  {report.semantic_reflection.mechanical_pass
                    ? "PASS" : "FAIL"}
                </strong>

              </div>

              <div>

                <small>SEMANTIC RISK</small>

                <strong>
                  {report.semantic_reflection
                    .assessment.risk.toUpperCase()}
                </strong>

              </div>

              <div>

                <small>LEXICAL PRESERVATION</small>

                <strong>
                  {report.semantic_reflection
                    .assessment.lexical_preservation_index}/100
                </strong>

              </div>

              <div>

                <small>SEMANTIC API CALLS</small>

                <strong>
                  {report.semantic_reflection.external_calls}
                </strong>

              </div>

            </div>

            {report.semantic_reflection
              .assessment.warnings.map((warning, index) => (

                <div key={index} className="afa-warning">

                  <CircleAlert size={17} />

                  <p>{warning.message}</p>

                </div>

              ))}

            <div className="afa-recommended-output">

              <small>RECOMMENDED OUTPUT</small>

              <pre>
                {report.semantic_reflection.recommended_output}
              </pre>

              {!report.semantic_reflection.accepted_repair && (

                <p>
                  Original response retained pending review.
                  It may still violate the original requirements.
                </p>

              )}

              <button
                type="button"
                className="afa-download"
                onClick={() =>
                  navigator.clipboard.writeText(
                    report.semantic_reflection!.recommended_output
                  ).catch(() =>
                    setError(
                      "Clipboard unavailable. Copy manually."
                    )
                  )
                }
              >
                COPY RECOMMENDED OUTPUT
                <ArrowRight size={14} />
              </button>

            </div>

            <p>
              Offline semantic reflection provides heuristic
              risk indicators, not independent factual verification.
            </p>

          </div>

        )}

        {report.cloud_result?.message && <div className="afa-warning"><CircleAlert size={18} /><p>{report.cloud_result.message}</p></div>}
        <div className="afa-budget"><div><small>EXTERNAL CALLS</small><strong>{report.budget.calls_attempted ?? "--"} / {report.budget.max_external_calls}</strong></div><div><small>OBSERVED TOKENS</small><strong>{report.budget.total_tokens ?? "—"}</strong></div><div><small>CALL LATENCY</small><strong>{report.budget.latency_ms == null ? "—" : `${report.budget.latency_ms} ms`}</strong></div></div>
        {report.cloud_eligible && !report.plan_id && <div className="afa-approval"><LockKeyhole size={20} /><div><strong>A targeted experiment is available.</strong><p>Prepare a private plan using your account. No external call is made until you approve it.</p><button onClick={() => void prepare()} disabled={!!busy}>{busy === "plan" ? "PREPARING..." : "PREPARE CLOUD PLAN"}<ArrowRight size={15} /></button></div></div>}

        {report.plan_status === "awaiting_approval" && (

          <div className="afa-v3-approval">

            <div className="afa-section-title">

              <span>CONTROLLED AUTONOMY / APPROVAL</span>

              <LockKeyhole size={18} />

            </div>

            <h3>Authorize the investigation.</h3>

            <p>
              Choose how much external computation the agent
              can use. Unnecessary requests are skipped.
            </p>

            <label className="afa-permission">

              <input type="checkbox" checked disabled />

              <div>

                <strong>Initial adaptive repair</strong>

                <small>
                  Required for cloud execution.
                  One model request.
                </small>

              </div>

              <span>01</span>

            </label>

            <label className="afa-permission">

              <input
                type="checkbox"
                checked={allowFallback}
                disabled={!!busy}
                onChange={e =>
                  setAllowFallback(e.target.checked)
                }
              />

              <div>

                <strong>Conditional fallback</strong>

                <small>
                  Permit one additional repair if
                  mechanical verification fails.
                </small>

              </div>

              <span>+01</span>

            </label>

            <label className="afa-permission">

              <input
                type="checkbox"
                checked={allowContextual}
                disabled={!!busy}
                onChange={e =>
                  {
                    setAllowContextual(e.target.checked);
                    if (!e.target.checked) {
                      setAllowRecovery(false);
                    }
                  }
                }
              />

              <div>

                <strong>Contextual semantic assessment</strong>

                <small>
                  Permit meaning evaluation after
                  successful mechanical verification.
                </small>

              </div>

              <span>+01</span>

            </label>

            <label className={
              `afa-permission afa-recovery-permission ${
                !allowContextual ? "unavailable" : ""
              }`
            }>

              <input
                type="checkbox"
                checked={allowContextual && allowRecovery}
                disabled={!!busy || !allowContextual}
                onChange={e =>
                  setAllowRecovery(e.target.checked)
                }
              />

              <div>

                <strong>Semantic-aware recovery</strong>

                <small>
                  If material semantic regression is reported,
                  permit one targeted recovery and one
                  subsequent semantic reassessment.
                </small>

                {!allowContextual && (
                  <small>
                    Requires contextual evaluation approval.
                  </small>
                )}

              </div>

              <span>+02</span>

            </label>

            <div className="afa-budget-preview">

              <small>MAXIMUM APPROVED MODEL REQUESTS</small>

              <strong>{approvedBudget}</strong>

              <div className="afa-budget-segments">

                {[0, 1, 2, 3, 4].map(index => (

                  <i
                    key={index}
                    className={
                      index < approvedBudget
                        ? "active" : ""
                    }
                  />

                ))}

              </div>

            </div>

            <p>
              Approved inputs and repair candidates may be
              transmitted to the configured AI provider.
              This plan consumes one daily experiment
              allowance, with up to {approvedBudget}
              provider requests.
            </p>

            <button
              className="afa-v3-run"
              onClick={() => void approve()}
              disabled={!!busy}
            >

              {busy === "cloud"
                ? "EXECUTING APPROVED PLAN..."
                : `APPROVE UP TO ${approvedBudget} REQUESTS`}

              <ArrowRight size={17} />

            </button>

          </div>

        )}

        {report.adaptive_attempts &&
          report.adaptive_attempts.length > 0 && (

          <div className="afa-evidence">

            <h3>Adaptive execution trace</h3>

            {report.adaptive_attempts.map((attempt, index) => (

              <details
                className="afa-attempt-record"
                key={index}
              >

                <summary>

                  Attempt {attempt.attempt}
                  {" / "}
                  {attempt.strategy.toUpperCase()}
                  {" / "}
                  {attempt.validation.passed_checks}
                  {" of "}
                  {attempt.validation.total_checks}
                  {" checks passed"}

                </summary>

                <p>
                  Observed tokens:
                  {" "}
                  {attempt.total_tokens ?? "Unavailable"}
                </p>

                <pre>{attempt.output}</pre>

              </details>

            ))}

          </div>

        )}

        {report.semantic_reflection?.contextual && (

          <div className="afa-contextual-result">

            <div className="afa-section-title">

              <span>CONTEXTUAL SEMANTIC EVIDENCE</span>

              <ShieldCheck size={17} />

            </div>

            <p>
              Status:
              {" "}
              {readable(
                report.semantic_reflection.contextual.status
              )}
            </p>

            {report.semantic_reflection.contextual
              .contextual_assessment && (() => {

                const assessment = report
                  .semantic_reflection!
                  .contextual!
                  .contextual_assessment!;

                const metrics = [
                  ["Meaning preservation",
                    assessment.meaning_preservation],
                  ["Information retention",
                    assessment.information_retention],
                  ["Factual consistency",
                    assessment.factual_consistency],
                  ["Task alignment",
                    assessment.task_alignment]
                ] as const;

                return <>

                  <h3>
                    {readable(
                      assessment.verdict
                    ).toUpperCase()}
                  </h3>

                  {metrics.map(([label, value]) => (

                    <div className="afa-contextual-metric"
                         key={label}>

                      <div>

                        <span>{label}</span>

                        <strong>{value}/100</strong>

                      </div>

                      <div className="afa-score-track">

                        <i style={{width: `${value}%`}} />

                      </div>

                    </div>

                  ))}

                  <p>{assessment.explanation}</p>

                  {assessment.issues.map((issue, index) => (

                    <div
                      key={index}
                      className="afa-warning"
                    >

                      <CircleAlert size={17} />

                      <div>

                        <strong>
                          {readable(issue.category)}
                          {" / "}
                          {issue.severity}
                        </strong>

                        <p>{issue.explanation}</p>

                      </div>

                    </div>

                  ))}

                </>;

              })()}

            <p>
              Model-assisted assessment is not independent
              factual proof.
            </p>

          </div>

        )}

        {report.semantic_recovery && (

          <section className="afa-sar-panel">

            <div className="afa-section-title">

              <span>SEMANTIC-AWARE RECOVERY / SAR</span>

              <ShieldCheck size={19} />

            </div>

            <div className="afa-sar-heading">

              <small>CONDITIONAL RECOVERY OUTCOME</small>

              <h3>
                {report.semantic_recovery.accepted
                  ? "Meaning recovered."
                  : "Recovery unresolved."}
              </h3>

              <p>
                {readable(report.semantic_recovery.status)}
              </p>

            </div>

            <div className="afa-sar-comparison">

              <div>

                <small>PREVIOUS CANDIDATE</small>

                <pre>
                  {report.semantic_recovery.previous_candidate}
                </pre>

              </div>

              <div>

                <small>RECOVERED CANDIDATE</small>

                <pre>
                  {report.semantic_recovery.recovered_candidate
                    ?.output ?? "No recovered candidate available."}
                </pre>

              </div>

            </div>

            <div className="afa-semantic-metrics">

              <div>

                <small>RECOVERY STAGE CALLS</small>

                <strong>
                  {report.semantic_recovery.metrics.recovery_calls}
                </strong>

              </div>

              <div>

                <small>REASSESSMENT STAGE CALLS</small>

                <strong>
                  {report.semantic_recovery.metrics.semantic_calls}
                </strong>

              </div>

              <div>

                <small>OBSERVED TOKENS</small>

                <strong>
                  {report.semantic_recovery.metrics.observed_tokens
                    ?? "Unavailable"}
                </strong>

              </div>

              <div>

                <small>MECHANICAL COMPLIANCE</small>

                <strong>
                  {report.semantic_recovery.recovered_candidate
                    ?.validation.compliance_score ?? "Unavailable"}
                </strong>

              </div>

            </div>

            <div className="afa-sar-decision">

              <small>FINAL GUARD DECISION</small>

              <h3>
                {readable(
                  report.semantic_recovery.recommendation.decision
                ).toUpperCase()}
              </h3>

              <p>
                {report.semantic_recovery.recommendation.reason}
              </p>

              <small>RECOMMENDED OUTPUT</small>

              <pre>
                {report.semantic_recovery.recommended_output}
              </pre>

              {!report.semantic_recovery.accepted && (

                <p>
                  Original response retained.
                  It may still violate the original constraints.
                </p>

              )}

            </div>

            <p>
              Semantic reassessment is model-assisted,
              not independent factual verification.
            </p>

          </section>

        )}

        <button className="afa-download" onClick={download}>DOWNLOAD FORENSIC REPORT <ArrowRight size={14} /></button>
        <details className="afa-limitations"><summary>Method and limitations</summary><ul>{report.limitations.map(item => <li key={item}>{item}</li>)}</ul></details>
      </>}
      {error && <div className="afa-warning" role="alert"><CircleAlert size={18} /><p>{error}</p></div>}
    </section></div>
  </main>;
}
