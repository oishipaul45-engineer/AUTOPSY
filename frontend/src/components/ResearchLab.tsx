import { apiFetch } from "../services/researchAccess";
import EvaluatorAgreement from "./EvaluatorAgreement";
import type { Agreement } from "./EvaluatorAgreement";
import ResearchTrialChart from "./ResearchTrialChart";
import AnimatedChart from "./AnimatedChart";
import { useState } from "react";
import {
  FlaskConical, Download, Activity
} from "lucide-react";

import "./ResearchLab.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

interface Trial {
  id: string;
  repeat: number;
  score: number;
  output: string;
  latency_seconds: number;
  output_tokens: number | null;
}

interface Group {
  id: string;
  prompt: string;
  outputs: Trial[];
  statistics: {
    completed_trials: number;
    mean: number;
    median: number;
    standard_deviation: number | null;
    minimum: number;
    maximum: number;
    mean_latency: number | null;
    mean_input_tokens: number | null;
    mean_output_tokens: number | null;
    mean_compliance_score: number | null;
  };
}

interface Report {
  evaluator_agreement?: Agreement | null;
  id: string;
  model: string;
  status: string;
  groups: Group[];
  elapsed_seconds: number;
  successful_generations: number;
  generation_attempts: number;
  comparison: {
    mean_score_difference: number;
    paired_mean_difference: number | null;
    experimental_wins: number;
    control_wins: number;
    ties: number;
  };
  failures: {
    group: string;
    trial: number;
    error_code: string;
  }[];
  limitations: string[];
}

export default function ResearchLab({
  prompt,
  onPromptChange
}: {
  prompt: string;
  onPromptChange: (value: string) => void;
}) {

  const [optimized, setOptimized] = useState("");
  const [expected, setExpected] = useState("");
  const [trials, setTrials] = useState(3);
  const [independent, setIndependent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  async function run() {

    setLoading(true);
    setError("");
    setReport(null);

    try {
      const res = await apiFetch(
        `${API}/api/research/run`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prompt,
            optimized_prompt: optimized,
            expected_result: expected,
            independent_evaluation: independent,
            trials
          }),
          signal: AbortSignal.timeout(600000)
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail : "Experiment failed."
        );
      }

      setReport(data);
      window.dispatchEvent(
        new CustomEvent("autopsy:research-complete", {
          detail: data
        })
      );


    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Experiment failed."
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
    const a = document.createElement("a");

    a.href = url;
    a.download = `autopsy-research-${report.id}.json`;
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const ready =
    !loading &&
    prompt.trim().length >= 3 &&
    optimized.trim().length >= 3 &&
    expected.trim().length >= 3 &&
    prompt.trim() !== optimized.trim();

  const display = (v: number | null) =>
    v === null ? "N/A" : v.toFixed(2);

  return (

    <section className="research-lab">

      <div className="research-heading">
        <span>MODULE 06 / RESEARCH LABORATORY</span>
        <FlaskConical size={30} />
      </div>

      <h2>
        Question everything.<br />
        Measure everything<span>.</span>
      </h2>

      <p className="research-muted">
        Controlled prompt experiments. Repeated trials.
        Measurable evidence instead of assumptions.
      </p>

      <div className="research-input-grid">

        <div>
          <label>GROUP A / CONTROL PROMPT</label>
          <textarea
            rows={6}
            value={prompt}
            disabled={loading}
            onChange={e => onPromptChange(e.target.value)}
            placeholder="Enter the original prompt..."
          />
        </div>

        <div>
          <label>GROUP B / EXPERIMENTAL PROMPT</label>
          <textarea
            rows={6}
            value={optimized}
            disabled={loading}
            onChange={e => setOptimized(e.target.value)}
            placeholder="Enter the improved prompt..."
          />
        </div>

      </div>

      <label>SHARED EXPECTED RESULT</label>

      <textarea
        rows={3}
        value={expected}
        disabled={loading}
        onChange={e => setExpected(e.target.value)}
        placeholder="Define the same success criteria for both groups..."
      />

      <div className="research-settings">

        <div>
          <label>TRIALS PER GROUP</label>

          <div className="research-trials">
            {[2, 3, 4, 5].map(n => (
              <button
                key={n}
                disabled={loading}
                aria-pressed={trials === n}
                className={trials === n ? "active" : ""}
                onClick={() => setTrials(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label>PLANNED API REQUESTS</label>
          <strong className="research-call-count">
            {trials * 2 + 1 + (independent ? trials * 2 : 0)}
          </strong>
          <small>
            {trials * 2} generations + 1 primary evaluation
            {independent ? ` + ${trials * 2} secondary reviews` : ""}
          </small>
        </div>

      </div>

      <label className="agreement-option">

        <input
          type="checkbox"
          checked={independent}
          disabled={loading}
          onChange={e => setIndependent(e.target.checked)}
        />

        <div>
          <strong>ENABLE INDEPENDENT EVALUATOR</strong>
          <small>
            Compare Gemini with OpenRouter evaluations.
            Adds up to {trials * 2} API requests and sends
            experiment responses to OpenRouter.
          </small>
        </div>

      </label>

      <button
        className="research-run"
        disabled={!ready}
        onClick={run}
      >
        <FlaskConical size={19} />
        {loading
          ? "EXPERIMENT IN PROGRESS..."
          : "INITIATE CONTROLLED EXPERIMENT"}
      </button>

      {loading && (
        <div className="research-loading">
          <Activity size={20} />
          Running randomized trials and evaluating evidence...
        </div>
      )}

      {error && (
        <div className="research-error" role="alert">
          {error}
        </div>
      )}

      {report && (

        <div className="research-results">

          <div className="research-verdict">

            <label>
              EXPERIMENT / {report.status.toUpperCase()}
            </label>

            <div className="research-delta">
              {report.comparison.mean_score_difference > 0
                ? "+" : ""}
              {report.comparison.mean_score_difference.toFixed(2)}
              <small> points</small>
            </div>

            <p>
              Observed difference in mean hybrid score
              (experimental minus control).
            </p>

            <small>
              {report.successful_generations}/
              {report.generation_attempts} successful generations
              {" | "}
              {report.elapsed_seconds}s total
            </small>

          </div>

          <div className="research-input-grid">

            {report.groups.map(group => (

              <article
                className="research-group"
                key={group.id}
              >

                <label>{group.id} GROUP</label>

                <div className="research-group-score">
                  {group.statistics.mean.toFixed(2)}
                  <small>/100</small>
                </div>

                {([
                  ["Completed trials", group.statistics.completed_trials],
                  ["Median", display(group.statistics.median)],
                  ["Standard deviation", display(group.statistics.standard_deviation)],
                  ["Minimum", group.statistics.minimum],
                  ["Maximum", group.statistics.maximum],
                  ["Mean latency (s)", display(group.statistics.mean_latency)],
                  ["Mean input tokens", display(group.statistics.mean_input_tokens)],
                  ["Mean output tokens", display(group.statistics.mean_output_tokens)],
                  ["Mean compliance", display(group.statistics.mean_compliance_score)]
                ] as [string, string | number][]).map(
                  ([name, value]) => (

                    <div className="research-stat" key={name}>
                      <span>{name}</span>
                      <strong>{value}</strong>
                    </div>

                  )
                )}

                <details>
                  <summary>Inspect tested prompt</summary>
                  <p>{group.prompt}</p>
                </details>

              </article>

            ))}

          </div>

          
      <AnimatedChart
        title="Mean performance comparison"
        color="#ffc247"
        max={100}
        unit="/100"
        vertical
        data={report.groups.map((group, index) => ({
          label: group.id,
          value: group.statistics.mean,
          color: index === 0 ? "#92988c" : "#ffc247"
        }))}
      />

      

      <AnimatedChart
        title="Output token efficiency"
        color="#00ffcc"
        data={report.groups.map((group, index) => ({
          label: group.id,
          value: group.statistics.mean_output_tokens,
          color: index === 0 ? "#92988c" : "#00ffcc"
        }))}
      />

      <AnimatedChart
        title="Generation latency comparison"
        color="#bd9aff"
        unit="s"
        data={report.groups.map((group, index) => ({
          label: group.id,
          value: group.statistics.mean_latency,
          color: index === 0 ? "#92988c" : "#bd9aff"
        }))}
      />

      <AnimatedChart
        title="Deterministic compliance"
        color="#ff9166"
        max={100}
        unit="%"
        data={report.groups.map(group => ({
          label: group.id,
          value: group.statistics.mean_compliance_score
        }))}
      />
    

          <ResearchTrialChart
            groups={report.groups}
            trials={report.generation_attempts / 2}
          />

          <div className="research-pairs">

            <div>
              <strong>
                {report.comparison.experimental_wins}
              </strong>
              <small>Experimental wins</small>
            </div>

            <div>
              <strong>
                {report.comparison.control_wins}
              </strong>
              <small>Control wins</small>
            </div>

            <div>
              <strong>{report.comparison.ties}</strong>
              <small>Ties</small>
            </div>

          </div>

          <div className="research-evidence">

            <label>RAW EXPERIMENTAL EVIDENCE</label>

            {report.groups.map(group => (
              <div key={group.id}>

                <h3>{group.id}</h3>

                {group.outputs.map(record => (

                  <details key={record.id}>

                    <summary>
                      Trial {record.repeat}
                      {" / Score: "}
                      {record.score.toFixed(2)}
                      {" / "}
                      {record.latency_seconds}s
                    </summary>

                    <p>{record.output}</p>

                  </details>

                ))}

              </div>
            ))}

          </div>

          {report.failures.map((failure, index) => (
            <div className="research-error" key={index}>
              {failure.group} / Trial {failure.trial}
              {" / Error: "}{failure.error_code}
            </div>
          ))}

          {report.evaluator_agreement && (
            <EvaluatorAgreement
              data={report.evaluator_agreement}
            />
          )}

          <div className="research-limitations">
            <label>RESEARCH LIMITATIONS</label>

            <p>Generation and evaluation model: {report.model}</p>

            {report.limitations.map(item => (
              <p key={item}>- {item}</p>
            ))}
          </div>

          <button
            className="research-export"
            onClick={download}
          >
            <Download size={17} />
            EXPORT RESEARCH DATASET
          </button>

        </div>

      )}

    </section>

  );
}
