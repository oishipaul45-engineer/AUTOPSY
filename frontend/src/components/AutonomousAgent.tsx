import { useEffect, useState } from "react";
import { Activity, ArrowRight, Check, CircleAlert, FlaskConical, LockKeyhole, ScanLine, ShieldCheck, Sparkles } from "lucide-react";
import { apiFetch } from "../services/researchAccess";
import "./AutonomousAgent.css";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8002";
type Input = { prompt: string; failed_output: string; expected_result: string };
type Check = {instruction: string; actual: string | number | null; passed: boolean | null; applicable: boolean};
type Stage = {stage: string; status: string; detail: string};
type Report = {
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
    try { setReport(await call<Report>(`/api/afa/plans/${encodeURIComponent(report.plan_id)}/execute`, {approved: true})); }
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
    <div className="afa-top"><span><span className="afa-pulse" /> AUTOPSY / AUTONOMOUS FORENSIC AGENT</span><span>V1.0 / EVIDENCE FIRST</span></div>
    <header className="afa-hero"><div><div className="afa-eyebrow"><ScanLine size={14} /> A MORE DELIBERATE INVESTIGATION</div><h1>Follow the<br /><em>evidence.</em></h1><p>One investigation, from deterministic checks to a verified repair. Cloud experiments wait for your approval.</p></div><div className="afa-emblem" aria-hidden="true"><div className="afa-ring" /><div className="afa-ring afa-ring-inner" /><img src="/autopsy-monogram.svg" alt="" /></div></header>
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
        <div className="afa-timeline">{report.plan.map((stage, index) => <div className="afa-step" key={stage.stage} style={{animationDelay: `${index * 90}ms`}}><div className="afa-step-marker">{stage.status === "completed" || stage.status === "available" ? <Check size={12} /> : <span />}</div><div><div className="afa-step-title"><strong>{stage.stage}</strong><small>{readable(stage.status)}</small></div><p>{stage.detail}</p></div></div>)}</div>
        {report.conflicts.length > 0 && <div className="afa-warning"><CircleAlert size={18} /><div><strong>Contradictory requirements</strong>{report.conflicts.map((c, i) => <p key={i}>{c.message}</p>)}</div></div>}
        <div className="afa-evidence"><h3>Measured checks <span>{report.validation_before.checks.length}</span></h3>{report.validation_before.checks.length ? report.validation_before.checks.map((check, index) => <div className="afa-check" key={index}><span className={check.passed === true ? "pass" : "fail"}>{check.passed === null ? "—" : check.passed ? "PASS" : "FAIL"}</span><div><strong>{check.instruction}</strong><small>Observed: {String(check.actual ?? "unavailable")}</small></div></div>) : <p>No supported mechanical constraints were extracted.</p>}</div>
        <div className="afa-evidence"><h3>Verified findings & unresolved failures</h3>
          <p>{report.verified_findings.length} supported check(s) pass in the selected output. {report.unresolved_failures.length} check(s) remain unresolved.</p>
          {report.unresolved_failures.map((check, index) => <div className="afa-check" key={index}><span className="fail">OPEN</span><div><strong>{check.instruction}</strong><small>Observed: {String(check.actual ?? "not applicable")}</small></div></div>)}
        </div>
        <div className="afa-evidence"><h3>Hypotheses & uncertainty</h3>{report.hypotheses.length ? report.hypotheses.map((h, i) => <p key={i}>{h}</p>) : <p>No structural rule findings. This does not establish correctness.</p>}<p>AFPM V2: {report.afpm.status}{risks.length ? ` · ${risks.length} flagged risk(s)` : ""}. {report.afpm.status !== "available" ? "Local model unavailable." : "Scores are not calibrated probabilities."}</p>{report.uncertainty != null && <details><summary>View uncertainty analysis</summary><pre>{JSON.stringify(report.uncertainty, null, 2)}</pre></details>}</div>
        {output && <div className="afa-evidence"><h3>{report.cloud_result ? "Cloud repair candidate" : "Verified local repair"}</h3><pre>{output}</pre><p>{report.cloud_result ? (report.cloud_result.verified_mechanically ? "Passes extracted mechanical checks. Meaning and facts remain unverified." : "The candidate did not pass all supported checks.") : "Passes extracted mechanical checks. Meaning and facts remain unverified."}</p></div>}
        {report.cloud_result?.message && <div className="afa-warning"><CircleAlert size={18} /><p>{report.cloud_result.message}</p></div>}
        <div className="afa-budget"><div><small>EXTERNAL CALLS</small><strong>{report.budget.calls_attempted ?? "--"} / {report.budget.max_external_calls}</strong></div><div><small>OBSERVED TOKENS</small><strong>{report.budget.total_tokens ?? "—"}</strong></div><div><small>CALL LATENCY</small><strong>{report.budget.latency_ms == null ? "—" : `${report.budget.latency_ms} ms`}</strong></div></div>
        {report.cloud_eligible && !report.plan_id && <div className="afa-approval"><LockKeyhole size={20} /><div><strong>A targeted experiment is available.</strong><p>Prepare a private plan using your account. No external call is made until you approve it.</p><button onClick={() => void prepare()} disabled={!!busy}>{busy === "plan" ? "PREPARING..." : "PREPARE CLOUD PLAN"}<ArrowRight size={15} /></button></div></div>}
        {report.plan_status === "awaiting_approval" && <div className="afa-approval"><FlaskConical size={20} /><div><strong>Approval required · maximum 1 external call</strong><p>Send the prompt, failed output, expected result, and measured violations to the configured model for one ACRE repair. This consumes one daily cloud request.</p><button onClick={() => void approve()} disabled={!!busy}>{busy === "cloud" ? "RUNNING APPROVED EXPERIMENT..." : "APPROVE & RUN ONE EXPERIMENT"}<ArrowRight size={15} /></button></div></div>}
        <button className="afa-download" onClick={download}>DOWNLOAD FORENSIC REPORT <ArrowRight size={14} /></button>
        <details className="afa-limitations"><summary>Method and limitations</summary><ul>{report.limitations.map(item => <li key={item}>{item}</li>)}</ul></details>
      </>}
      {error && <div className="afa-warning" role="alert"><CircleAlert size={18} /><p>{error}</p></div>}
    </section></div>
  </main>;
}
