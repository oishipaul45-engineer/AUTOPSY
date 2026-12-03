import { apiFetch } from "../services/researchAccess";
import { useState } from "react";
import { FlaskConical, Activity, Download } from "lucide-react";
import AnimatedChart from "./AnimatedChart";
import "./ValidationLab.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

interface Summary {
  planned: number;
  completed: number;
  generation_failures: number;
  baseline_passes: number;
  final_passes: number;
  baseline_pass_rate: number | null;
  final_pass_rate: number | null;
  initial_failures: number;
  recovered: number;
  recovery_rate: number | null;
  local_recoveries: number;
  repair_api_calls: number;
  regeneration_attempts: number;
  regeneration_passes: number;
  regeneration_recovery_rate: number | null;
  matched_comparisons: number;
  matched_repair_passes: number;
  matched_regeneration_passes: number;
  observed_baseline_tokens: number | null;
  observed_repair_tokens: number | null;
  observed_regeneration_tokens: number | null;
}

interface Candidate {
  output: string;
  validation: {
    compliance_score: number | null;
    word_count: number;
    character_count: number;
    checks: {
      instruction: string;
      passed: boolean | null;
      actual: unknown;
    }[];
  };
}

interface Result {
  id: string;
  category: string;
  prompt: string;
  original: Candidate | null;
  selected: Candidate | null;
  regeneration: Candidate | null;
  baseline_pass: boolean;
  final_pass: boolean;
  regeneration_pass: boolean | null;
  repair_source: string;
  repair_tokens: number | null;
  errors: {
    stage: string;
    type: string;
  }[];
}

interface Report {
  id: string;
  model: string;
  summary: Summary;
  categories: (Summary & {category: string})[];
  results: Result[];
  elapsed_seconds: number;
  limitations: string[];
}

const CATEGORIES = [
  "Word count",
  "Character limit",
  "JSON format",
  "Required phrase",
  "Prohibited phrase",
  "Combined constraints"
];

const number = (value: number | null) =>
  value === null
    ? "N/A"
    : Number(value.toFixed(2)).toLocaleString();

const percent = (value: number | null) =>
  value === null ? "N/A" : `${number(value)}%`;

function ratio(n: number, d: number) {
  return d ? 100 * n / d : null;
}

function ResultCandidate({
  label,
  candidate
}: {
  label: string;
  candidate: Candidate | null;
}) {

  return (

    <div className="validation-candidate">

      <small>{label}</small>

      {candidate ? (

        <>

          <pre>{candidate.output}</pre>

          {candidate.validation.checks.map(
            (check, index) => (

              <div
                className="validation-check"
                key={index}
              >

                <span>{check.instruction}</span>

                <strong style={{
                  color: check.passed
                    ? "#cbf640"
                    : "#ff9166"
                }}>
                  {check.passed === null
                    ? "N/A"
                    : check.passed ? "PASS" : "FAIL"}
                </strong>

              </div>

            )
          )}

        </>

      ) : (

        <p>No response available.</p>

      )}

    </div>

  );
}

export default function ValidationLab() {

  const [categories, setCategories] = useState(6);
  const [trials, setTrials] = useState(1);
  const [attempts, setAttempts] = useState(1);
  const [compare, setCompare] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  const [filter, setFilter] = useState("ALL");

  const planned = categories * 2 * trials;

  const maximumCalls =
    planned * (1 + attempts + Number(compare));

  async function run() {

    setLoading(true);
    setError("");
    setReport(null);

    try {

      const response = await apiFetch(
        `${API}/api/validation/run`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            categories,
            trials,
            max_attempts: attempts,
            compare_regeneration: compare
          }),
          signal: AbortSignal.timeout(1200000)
        }
      );

      const data = await response.json();

      if (!response.ok) {

        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Validation experiment failed."
        );

      }

      setReport(data);
      setFilter("ALL");

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : "Validation experiment failed."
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

    link.download =
      `autopsy-validation-${report.id}.json`;

    link.click();

    setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );
  }

  const stats = report?.summary;

  const visibleRows = report?.results.filter(row => {

    if (filter === "RECOVERED") {
      return row.original &&
        !row.baseline_pass &&
        row.final_pass;
    }

    if (filter === "UNRESOLVED") {
      return !row.final_pass;
    }

    return true;

  }) ?? [];

  return (

    <section className="validation-panel">

      <div className="validation-heading">

        <small>
          MODULE 11 / EMPIRICAL VALIDATION
        </small>

        <FlaskConical size={30} />

      </div>

      <h2>Prove it.</h2>

      <p>
        Compare ordinary generation, adaptive repair
        and optional regeneration across a predefined
        constraint-compliance benchmark.
      </p>

      <div className="validation-settings">

        <label>

          TEST CATEGORY COUNT

          <select
            value={categories}
            disabled={loading}
            onChange={e =>
              setCategories(Number(e.target.value))
            }
          >

            {[1,2,3,4,5,6].map(n => (
              <option key={n} value={n}>
                {n} categories / {n * 2} cases
              </option>
            ))}

          </select>

        </label>

        <label>

          REPEATS PER CASE

          <select
            value={trials}
            disabled={loading}
            onChange={e =>
              setTrials(Number(e.target.value))
            }
          >
            <option value={1}>1 repeat</option>
            <option value={2}>2 repeats</option>
          </select>

        </label>

        <label>

          MAXIMUM AI REPAIR ATTEMPTS

          <select
            value={attempts}
            disabled={loading}
            onChange={e =>
              setAttempts(Number(e.target.value))
            }
          >
            <option value={1}>1 attempt</option>
            <option value={2}>2 attempts</option>
          </select>

        </label>

      </div>

      <div className="validation-categories">

        {CATEGORIES.map((category, index) => (

          <div
            key={category}
            className={
              index < categories ? "selected" : ""
            }
          >

            <small>0{index + 1}</small>

            <p>{category}</p>

            <span>2 TEST CASES</span>

          </div>

        ))}

      </div>

      <label className="validation-option">

        <input
          type="checkbox"
          checked={compare}
          disabled={loading}
          onChange={e =>
            setCompare(e.target.checked)
          }
        />

        Compare against ordinary regeneration
        when the baseline fails.

      </label>

      <div className="validation-metrics">

        <div>
          <small>PLANNED GENERATIONS</small>
          <strong>{planned}</strong>
        </div>

        <div>
          <small>MAXIMUM PLANNED API CALLS</small>
          <strong>{maximumCalls}</strong>
        </div>

      </div>

      <p>
        No AI evaluator is used. Mechanical checks
        run locally. Actual API calls depend on how
        many original responses fail.
      </p>

      <button
        className="validation-run"
        disabled={loading}
        onClick={run}
      >

        <Activity size={19} />

        {loading
          ? "EXECUTING VALIDATION SUITE..."
          : "RUN VALIDATION EXPERIMENT"}

      </button>

      {loading && (

        <div className="validation-loading">
          <i />
        </div>

      )}

      {error && (

        <p className="validation-error" role="alert">
          {error}
        </p>

      )}

      {report && stats && (

        <div className="validation-report">

          <small>
            {report.model} / MEASURED RESULTS
          </small>

          <h3>Experimental evidence.</h3>

          <div className="validation-metrics">

            {[
              ["BASELINE PASS RATE",
                percent(stats.baseline_pass_rate)],
              ["FINAL PASS RATE",
                percent(stats.final_pass_rate)],
              ["FAILED OUTPUTS RECOVERED",
                `${stats.recovered}/${stats.initial_failures}`],
              ["RECOVERY RATE",
                percent(stats.recovery_rate)],
              ["LOCAL RECOVERIES",
                stats.local_recoveries],
              ["COMPLETED GENERATIONS",
                `${stats.completed}/${stats.planned}`]
            ].map(([label,value]) => (

              <div key={label}>

                <small>{label}</small>

                <strong>{value}</strong>

              </div>

            ))}

          </div>

          {stats.baseline_pass_rate !== null &&
            stats.final_pass_rate !== null && (

            <div className="validation-effect">

              <small>OBSERVED PASS-RATE CHANGE</small>

              <strong>

                +{number(
                  stats.final_pass_rate -
                  stats.baseline_pass_rate
                )} percentage points

              </strong>

            </div>

          )}

          <AnimatedChart
            title="Overall mechanical pass rates"
            max={100}
            unit="%"
            color="#cbf640"
            vertical
            data={[
              {
                label: "Baseline",
                value: stats.baseline_pass_rate,
                color: "#ff9166"
              },
              {
                label: "ACRE pipeline",
                value: stats.final_pass_rate,
                color: "#cbf640"
              }
            ]}
          />

          <div className="validation-chart">

            <small>
              CATEGORY-WISE PERFORMANCE
            </small>

            <div className="validation-chart-grid">

              {report.categories.map(category => (

                <div
                  className="validation-chart-group"
                  key={category.category}
                >

                  <div className="validation-bars">

                    {[
                      {
                        value: category.baseline_pass_rate,
                        color: "#ff9166"
                      },
                      {
                        value: category.final_pass_rate,
                        color: "#cbf640"
                      }
                    ].map((bar,index) => (

                      <div
                        key={index}
                        className="validation-bar-track"
                      >

                        <span>{percent(bar.value)}</span>

                        <div
                          className="validation-bar"
                          style={{
                            height: `${bar.value ?? 0}%`,
                            background: bar.color
                          }}
                        />

                      </div>

                    ))}

                  </div>

                  <p>{category.category}</p>

                </div>

              ))}

            </div>

            <div className="validation-legend">

              <span style={{color:"#ff9166"}}>
                BASELINE
              </span>

              <span style={{color:"#cbf640"}}>
                ACRE
              </span>

            </div>

          </div>

          <h3>Repair versus regeneration.</h3>

          <AnimatedChart
            title="Recovery on matched failed cases"
            max={100}
            unit="%"
            color="#bd9aff"
            vertical
            data={[
              {
                label: "Regeneration",
                value: ratio(
                  stats.matched_regeneration_passes,
                  stats.matched_comparisons
                ),
                color: "#bd9aff"
              },
              {
                label: "ACRE",
                value: ratio(
                  stats.matched_repair_passes,
                  stats.matched_comparisons
                ),
                color: "#cbf640"
              }
            ]}
          />

          <p>
            Matched cases: {stats.matched_comparisons}.
            Only initially failed responses with
            both strategies available are included
            in this comparison.
          </p>

          <h3>Resource consumption.</h3>

          <div className="validation-metrics">

            {[
              ["BASELINE TOKENS",
                number(stats.observed_baseline_tokens)],
              ["ADDITIONAL REPAIR TOKENS",
                number(stats.observed_repair_tokens)],
              ["ADDITIONAL REGENERATION TOKENS",
                number(stats.observed_regeneration_tokens)],
              ["REPAIR API CALLS",
                stats.repair_api_calls],
              ["FAILED BASELINE REQUESTS",
                stats.generation_failures],
              ["ELAPSED SECONDS",
                number(report.elapsed_seconds)]
            ].map(([label,value]) => (

              <div key={label}>

                <small>{label}</small>

                <strong>{value}</strong>

              </div>

            ))}

          </div>

          <h3>Individual case evidence.</h3>

          <div className="validation-filters">

            {["ALL","RECOVERED","UNRESOLVED"].map(id => (

              <button
                key={id}
                className={id === filter ? "active" : ""}
                onClick={() => setFilter(id)}
              >
                {id}
              </button>

            ))}

          </div>

          {visibleRows.length === 0 && (
            <p>No cases match this filter.</p>
          )}

          {visibleRows.map(row => (

            <details key={row.id}>

              <summary>

                <span>
                  {row.id} / {row.category}
                </span>

                <strong style={{
                  color: row.final_pass
                    ? "#cbf640" : "#ff9166"
                }}>

                  {!row.original
                    ? "API FAILURE"
                    : row.baseline_pass
                      ? "BASELINE PASSED"
                      : row.final_pass
                        ? "RECOVERED"
                        : "UNRESOLVED"}

                </strong>

              </summary>

              <p>{row.prompt}</p>

              <p>
                Repair source: {row.repair_source}
                {" / Additional tokens: "}
                {row.repair_tokens ?? "N/A"}
              </p>

              <div className="validation-evidence">

                <ResultCandidate
                  label="ORIGINAL"
                  candidate={row.original}
                />

                <ResultCandidate
                  label="ACRE SELECTED RESPONSE"
                  candidate={row.selected}
                />

              </div>

              {row.regeneration && (

                <ResultCandidate
                  label="ORDINARY REGENERATION"
                  candidate={row.regeneration}
                />

              )}

              {row.errors.map((item,index) => (

                <p
                  className="validation-error"
                  key={index}
                >
                  {item.stage}: {item.type}
                </p>

              ))}

            </details>

          ))}

          <details>

            <summary>
              Scientific limitations
            </summary>

            {report.limitations.map(item => (
              <p key={item}>{item}</p>
            ))}

          </details>

          <button
            className="validation-run"
            onClick={download}
          >

            <Download size={18} />

            EXPORT COMPLETE VALIDATION EVIDENCE

          </button>

        </div>

      )}

    </section>

  );
}
