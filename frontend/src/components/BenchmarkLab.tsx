import { apiFetch } from "../services/researchAccess";
import { useState } from "react";
import AnimatedChart from "./AnimatedChart";
import EvaluatorAgreement from "./EvaluatorAgreement";
import type { Agreement } from "./EvaluatorAgreement";
import "./BenchmarkLab.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

const COLORS: Record<string, string> = {
  BASELINE: "#aaaaaa",
  GENERIC: "#bd9aff",
  AUTOPSY: "#cbf640"
};

interface Group {
  id: string;
  prompt: string;
  outputs: {
    id: string;
    output: string;
    score: number;
  }[];
  optimization: {
    total_tokens: number | null;
    latency_seconds: number;
    diagnosis_seconds?: number;
  };
  statistics: {
    completed_trials: number;
    mean_score: number;
    mean_compliance: number | null;
    mean_total_tokens: number | null;
    mean_output_tokens: number | null;
    mean_latency: number | null;
    observed_total_tokens: number | null;
    truncated_responses: number;
    standard_deviation: number | null;
  };
}

interface Report {
  id: string;
  model: string;
  status: string;
  groups: Group[];
  elapsed_seconds: number;
  evaluator_agreement: Agreement | null;
  agreement_error: string | null;
  comparison: {
    autopsy_vs_generic_mean_difference: number;
    autopsy_paired_wins: number;
    generic_paired_wins: number;
    paired_ties: number;
  };
  failures: {
    group: string;
    trial: number;
    error_type: string;
  }[];
  limitations: string[];
}

export default function BenchmarkLab({
  prompt,
  onPromptChange
}: {
  prompt: string;
  onPromptChange: (value: string) => void;
}) {

  const [expected, setExpected] = useState("");
  const [trials, setTrials] = useState(2);
  const [independent, setIndependent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  const format = (value: number | null) =>
    value === null ? "N/A" : value.toFixed(2);

  async function run() {

    setLoading(true);
    setError("");
    setReport(null);

    try {

      const response = await apiFetch(
        `${API}/api/benchmark/run`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prompt,
            expected_result: expected,
            trials,
            independent_evaluation: independent
          }),
          signal: AbortSignal.timeout(600000)
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Benchmark failed."
        );
      }

      setReport(data);

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : "Benchmark failed."
      );

    } finally {

      setLoading(false);
    }
  }

  function download() {

    if (!report) return;

    const blob = new Blob(
      [JSON.stringify(report, null, 2)],
      {type: "application/json"}
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `autopsy-benchmark-${report.id}.json`;
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const ready =
    !loading &&
    confirmed &&
    prompt.trim().length >= 3 &&
    expected.trim().length >= 3;

  return (

    <section className="benchmark-lab">

      <small>MODULE 08 / BENCHMARK LABORATORY</small>

      <h2>Survival of the smartest.</h2>

      <p>
        Compare original prompts, ordinary AI rewriting
        and AFPM diagnosis-guided rewriting.
      </p>

      <div className="benchmark-arms">

        {["BASELINE", "GENERIC", "AUTOPSY"].map(id => (

          <div key={id} style={{borderColor: COLORS[id]}}>

            <small style={{color: COLORS[id]}}>{id}</small>

            <p>
              {id === "BASELINE"
                ? "Original prompt"
                : id === "GENERIC"
                  ? "Standard LLM rewrite"
                  : "Diagnosis-guided rewrite"}
            </p>

          </div>

        ))}

      </div>

      <label>ORIGINAL PROMPT</label>

      <textarea
        value={prompt}
        disabled={loading}
        rows={5}
        onChange={e => {
          onPromptChange(e.target.value);
          setConfirmed(false);
        }}
      />

      <label>SHARED SUCCESS CRITERIA</label>

      <textarea
        value={expected}
        disabled={loading}
        rows={4}
        onChange={e => {
          setExpected(e.target.value);
          setConfirmed(false);
        }}
      />

      <div className="benchmark-controls">

        <label>TRIALS PER GROUP</label>

        {[2, 3].map(value => (

          <button
            key={value}
            disabled={loading}
            className={
              trials === value ? "selected" : ""
            }
            onClick={() => setTrials(value)}
          >
            {value}
          </button>

        ))}

      </div>

      <label className="benchmark-check">

        <input
          type="checkbox"
          checked={confirmed}
          disabled={loading}
          onChange={e => setConfirmed(e.target.checked)}
        />

        I confirm that the original prompt contains
        the same intended task and success requirements.

      </label>

      <label className="benchmark-check">

        <input
          type="checkbox"
          checked={independent}
          disabled={loading}
          onChange={e => setIndependent(e.target.checked)}
        />

        Enable secondary OpenRouter evaluation.
        Experiment data will be sent to OpenRouter.

      </label>

      <p>
        Planned requests:
        {" "}{2 + trials * 3 + 1 +
          (independent ? trials * 3 : 0)}
      </p>

      <button
        className="benchmark-run"
        disabled={!ready}
        onClick={run}
      >
        {loading
          ? "EXECUTING CONTROLLED BENCHMARK..."
          : "INITIATE THREE-WAY BENCHMARK"}
      </button>

      {loading && (
        <div className="benchmark-loading">
          <i />
        </div>
      )}

      {error && (
        <p role="alert" className="benchmark-error">
          {error}
        </p>
      )}

      {report && (

        <div className="benchmark-report">

          <small>
            {report.model} / {report.status.toUpperCase()}
          </small>

          <div className="benchmark-arms">

            {report.groups.map(group => (

              <div
                key={group.id}
                style={{borderColor: COLORS[group.id]}}
              >

                <small style={{color: COLORS[group.id]}}>
                  {group.id}
                </small>

                <strong style={{color: COLORS[group.id]}}>
                  {group.statistics.mean_score.toFixed(1)}
                </strong>

                <p>
                  {group.statistics.completed_trials}
                  {" successful trials"}
                </p>

              </div>

            ))}

          </div>

          <AnimatedChart
            title="Mean hybrid response quality"
            color="#cbf640"
            max={100}
            unit="/100"
            vertical
            data={report.groups.map(group => ({
              label: group.id,
              value: group.statistics.mean_score,
              color: COLORS[group.id]
            }))}
          />

          <AnimatedChart
            title="Mean generation token consumption"
            color="#cbf640"
            unit=" tokens"
            vertical
            data={report.groups
              .filter(g =>
                g.statistics.mean_total_tokens !== null
              )
              .map(g => ({
                label: g.id,
                value: g.statistics.mean_total_tokens!,
                color: COLORS[g.id]
              }))}
          />

          <AnimatedChart
            title="Observed tokens including rewrite overhead"
            color="#cbf640"
            unit=" tokens"
            vertical
            data={report.groups
              .filter(g =>
                g.statistics.observed_total_tokens !== null
              )
              .map(g => ({
                label: g.id,
                value: g.statistics.observed_total_tokens!,
                color: COLORS[g.id]
              }))}
          />

          <div className="benchmark-verdict">

            <small>AUTOPSY VS GENERIC REWRITE</small>

            <strong>
              {report.comparison
                .autopsy_vs_generic_mean_difference > 0
                ? "+" : ""}
              {report.comparison
                .autopsy_vs_generic_mean_difference.toFixed(2)}
              {" pts"}
            </strong>

            <p>
              {report.comparison
                .autopsy_vs_generic_mean_difference > 0
                ? "AUTOPSY scored higher in this experiment."
                : report.comparison
                    .autopsy_vs_generic_mean_difference < 0
                  ? "Generic rewriting scored higher in this experiment."
                  : "Both rewriting approaches achieved the same mean score."}
            </p>

            <p>
              Paired wins:
              {" "}{report.comparison.autopsy_paired_wins}
              {" AUTOPSY / "}
              {report.comparison.generic_paired_wins}
              {" GENERIC / "}
              {report.comparison.paired_ties}
              {" ties"}
            </p>

          </div>

          <div className="benchmark-table">

            <table>

              <thead>
                <tr>
                  <th>MEASUREMENT</th>
                  {report.groups.map(g => (
                    <th key={g.id}>{g.id}</th>
                  ))}
                </tr>
              </thead>

              <tbody>

                <tr>
                  <td>Compliance / 100</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {format(g.statistics.mean_compliance)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td>Mean latency / seconds</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {format(g.statistics.mean_latency)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td>Rewrite tokens</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {g.optimization.total_tokens ?? "N/A"}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td>Rewrite latency / seconds</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {format(g.optimization.latency_seconds)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td>Local diagnosis / seconds</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {format(g.optimization.diagnosis_seconds ?? 0)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td>Score standard deviation</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {format(g.statistics.standard_deviation)}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td>Truncated responses</td>
                  {report.groups.map(g => (
                    <td key={g.id}>
                      {g.statistics.truncated_responses}
                    </td>
                  ))}
                </tr>

              </tbody>

            </table>

          </div>

          {report.groups.map(group => (

            <details key={group.id}>

              <summary>
                Inspect {group.id} prompt and responses
              </summary>

              <pre>{group.prompt}</pre>

              {group.outputs.map(record => (

                <article key={record.id}>

                  <small>
                    {record.id} / SCORE {record.score}
                  </small>

                  <pre>{record.output}</pre>

                </article>

              ))}

            </details>

          ))}

          {!!report.failures.length && (

            <div className="benchmark-error">

              {report.failures.map(failure => (

                <p key={`${failure.group}-${failure.trial}`}>
                  {failure.group} / Trial {failure.trial}
                  {" failed: "}{failure.error_type}
                </p>

              ))}

            </div>

          )}

          {report.evaluator_agreement && (
            <EvaluatorAgreement
              data={report.evaluator_agreement}
            />
          )}

          {report.agreement_error && (
            <p>Secondary evaluation unavailable.</p>
          )}

          <details>

            <summary>Scientific limitations</summary>

            {report.limitations.map(item => (
              <p key={item}>{item}</p>
            ))}

          </details>

          <button
            className="benchmark-run"
            onClick={download}
          >
            EXPORT COMPLETE BENCHMARK REPORT
          </button>

        </div>

      )}

    </section>
  );
}
