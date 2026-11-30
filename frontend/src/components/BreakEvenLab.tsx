import { useMemo, useState } from "react";
import { Activity, Upload, Calculator } from "lucide-react";
import AnimatedChart from "./AnimatedChart";
import "./BreakEvenLab.css";

interface Scenario {
  name: string;
  baseline: number;
  optimized: number;
  overhead: number;
  baselineQuality: number | null;
  optimizedQuality: number | null;
}

interface BenchmarkGroup {
  id: string;
  optimization: {
    total_tokens: number | null;
  };
  statistics: {
    mean_total_tokens: number | null;
    mean_score: number;
    completed_trials: number;
  };
}

interface RepairSummary {
  source: string;
  status: string;
  tokens: number | null;
  calls: number;
  evaluationCalls: number;
  elapsed: number;
  before: number | null;
  after: number | null;
}

const INITIAL: Scenario = {
  name: "Illustrative scenario",
  baseline: 500,
  optimized: 300,
  overhead: 1200,
  baselineQuality: null,
  optimizedQuality: null
};

const validNumber = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0;

const validScore = (value: unknown): value is number =>
  validNumber(value) && value <= 100;

const format = (value: number) =>
  Number(value.toFixed(2)).toLocaleString();

export default function BreakEvenLab() {

  const [scenario, setScenario] =
    useState<Scenario>(INITIAL);

  const [executions, setExecutions] =
    useState(50);

  const [source, setSource] =
    useState("ILLUSTRATIVE / NOT MEASURED");

  const [groups, setGroups] =
    useState<BenchmarkGroup[]>([]);

  const [repair, setRepair] =
    useState<RepairSummary | null>(null);

  const [error, setError] = useState("");

  const [chartVersion, setChartVersion] = useState(0);

  const [priceEnabled, setPriceEnabled] =
    useState(false);

  const [blendedPrice, setBlendedPrice] =
    useState(0);

  const result = useMemo(() => {

    const { baseline, optimized, overhead } = scenario;

    const savingPerRun = baseline - optimized;

    const baselineTotal = baseline * executions;

    const optimizedTotal =
      overhead + optimized * executions;

    const netSaving = baselineTotal - optimizedTotal;

    const breakEven =
      savingPerRun > 0
        ? Math.ceil(overhead / savingPerRun)
        : savingPerRun === 0 && overhead === 0
          ? 0
          : null;

    const savingPercent =
      baselineTotal > 0
        ? netSaving / baselineTotal * 100
        : null;

    return {
      savingPerRun,
      baselineTotal,
      optimizedTotal,
      netSaving,
      breakEven,
      savingPercent
    };

  }, [scenario, executions]);

  function selectGroup(
    all: BenchmarkGroup[],
    id: string
  ) {

    const baseline =
      all.find(g => g.id === "BASELINE");

    const candidate =
      all.find(g => g.id === id);

    if (
      !baseline ||
      !candidate ||
      !validNumber(
        baseline.statistics.mean_total_tokens
      ) ||
      !validNumber(
        candidate.statistics.mean_total_tokens
      ) ||
      !validNumber(
        candidate.optimization.total_tokens
      )
    ) {

      setError(
        "Required token measurements are unavailable."
      );

      return;
    }

    setScenario({
      name: id,
      baseline:
        baseline.statistics.mean_total_tokens,
      optimized:
        candidate.statistics.mean_total_tokens,
      overhead:
        candidate.optimization.total_tokens,
      baselineQuality:
        validScore(baseline.statistics.mean_score)
          ? baseline.statistics.mean_score
          : null,
      optimizedQuality:
        validScore(candidate.statistics.mean_score)
          ? candidate.statistics.mean_score
          : null
    });

    setSource("IMPORTED BENCHMARK / PROJECTED REUSE");

    setChartVersion(v => v + 1);

    setError("");
  }

  async function importReport(file: File) {

    setError("");

    try {

      if (file.size > 10 * 1024 * 1024) {
        throw new Error("Report exceeds 10 MB.");
      }

      const data = JSON.parse(await file.text());

      if (
        data.protocol === "three-arm-benchmark-v1" &&
        Array.isArray(data.groups)
      ) {

        const candidates: BenchmarkGroup[] =
          data.groups;

        if (!candidates.every(g =>
          typeof g.id === "string" &&
          g.statistics &&
          g.optimization &&
          validNumber(g.statistics.completed_trials)
        )) {
          throw new Error("Invalid benchmark groups.");
        }

        const baseline = candidates.find(
          g => g.id === "BASELINE"
        );

        const autopsy = candidates.find(
          g => g.id === "AUTOPSY"
        );

        if (!baseline || !autopsy) {
          throw new Error(
            "Baseline or AUTOPSY group missing."
          );
        }

        setGroups(candidates);
        selectGroup(candidates, "AUTOPSY");

      } else if (
        ["ACRE-v1", "ACRE-v2"].includes(data.engine)
      ) {

        const metrics = data.metrics;

        if (
          !metrics ||
          !validNumber(metrics.repair_calls) ||
          !validNumber(metrics.evaluation_calls) ||
          !validNumber(metrics.elapsed_seconds)
        ) {
          throw new Error("Invalid repair metrics.");
        }

        setRepair({
          source:
            data.repair_source || "model",
          status:
            String(data.status || "unknown"),
          tokens:
            validNumber(metrics.observed_repair_tokens)
              ? metrics.observed_repair_tokens
              : null,
          calls:
            metrics.repair_calls,
          evaluationCalls:
            metrics.evaluation_calls,
          elapsed:
            metrics.elapsed_seconds,
          before:
            validScore(
              data.original?.validation?.compliance_score
            )
              ? data.original.validation.compliance_score
              : null,
          after:
            validScore(
              data.selected?.validation?.compliance_score
            )
              ? data.selected.validation.compliance_score
              : null
        });

      } else {

        throw new Error(
          "Import an AUTOPSY benchmark or ACRE repair report."
        );

      }

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : "Report import failed."
      );

    }
  }

  function changeScenario(
    key: "baseline" | "optimized" | "overhead",
    raw: string
  ) {

    const value = Number(raw);

    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1000000000
    ) return;

    setScenario(previous => ({
      ...previous,
      name: "Manual scenario",
      [key]: value,
      baselineQuality: null,
      optimizedQuality: null
    }));

    setSource("MANUAL / HYPOTHETICAL PROJECTION");
  }

  const plotMax = Math.max(
    1,
    result.baselineTotal,
    result.optimizedTotal,
    scenario.overhead
  ) * 1.12;

  const x = (n: number) =>
    70 + n / executions * 650;

  const y = (tokens: number) =>
    310 - tokens / plotMax * 265;

  const baselinePath =
    `M ${x(0)} ${y(0)} ` +
    `L ${x(executions)} ${y(result.baselineTotal)}`;

  const optimizedPath =
    `M ${x(0)} ${y(scenario.overhead)} ` +
    `L ${x(executions)} ${y(result.optimizedTotal)}`;

  const intersection =
    result.savingPerRun > 0
      ? scenario.overhead / result.savingPerRun
      : null;

  const visibleIntersection =
    intersection !== null &&
    intersection <= executions;

  const qualityDelta =
    scenario.baselineQuality !== null &&
    scenario.optimizedQuality !== null
      ? scenario.optimizedQuality -
        scenario.baselineQuality
      : null;

  return (

    <section className="be-panel">

      <div className="be-heading">
        <small>
          COMPUTATIONAL ECONOMICS / LIVE PROJECTION
        </small>
        <Calculator size={28} />
      </div>

      <h2>Every token counts.</h2>

      <p>
        Compare cumulative generation consumption
        with one-time optimization overhead.
      </p>

      <div className="be-import">

        <Upload size={22} />

        <div>
          <strong>IMPORT EXPERIMENTAL EVIDENCE</strong>
          <p>
            Accepts benchmark and ACRE JSON reports.
            Files are processed locally in your browser.
          </p>
        </div>

        <label className="be-upload-button">

          IMPORT JSON

          <input
            type="file"
            accept=".json,application/json"
            onChange={e => {
              const file = e.target.files?.[0];
              if (file) void importReport(file);
              e.target.value = "";
            }}
          />

        </label>

      </div>

      {error && (
        <p role="alert" className="be-error">
          {error}
        </p>
      )}

      {!!groups.length && (

        <div className="be-switch">

          {["GENERIC", "AUTOPSY"].map(id => (

            <button
              key={id}
              className={
                scenario.name === id ? "active" : ""
              }
              onClick={() => selectGroup(groups, id)}
            >
              {id}
            </button>

          ))}

        </div>

      )}

      <small>{source}</small>

      <div className="be-inputs">

        {([
          ["baseline", "BASELINE TOKENS / RUN"],
          ["optimized", "OPTIMIZED TOKENS / RUN"],
          ["overhead", "ONE-TIME REWRITE TOKENS"]
        ] as const).map(([key, label]) => (

          <label key={key}>

            {label}

            <input
              type="number"
              min="0"
              max="1000000000"
              step="any"
              value={scenario[key]}
              onChange={e =>
                changeScenario(key, e.target.value)
              }
            />

          </label>

        ))}

      </div>

      <div className="be-range">

        <div>
          <small>PROJECTED FUTURE EXECUTIONS</small>
          <strong>{executions.toLocaleString()}</strong>
        </div>

        <input
          aria-label="Projected future executions"
          type="range"
          min="1"
          max="1000"
          value={executions}
          onChange={e =>
            setExecutions(Number(e.target.value))
          }
        />

      </div>

      <div className="be-metrics">

        <div>
          <small>BREAK-EVEN EXECUTIONS</small>
          <strong>
            {result.breakEven === null
              ? "NEVER"
              : format(result.breakEven)}
          </strong>
        </div>

        <div>
          <small>NET TOKEN SAVINGS</small>
          <strong style={{
            color: result.netSaving >= 0
              ? "#cbf640" : "#ff9166"
          }}>
            {format(result.netSaving)}
          </strong>
        </div>

        <div>
          <small>PER-RUN TOKEN SAVINGS</small>
          <strong>
            {format(result.savingPerRun)}
          </strong>
        </div>

        <div>
          <small>PROJECTED REDUCTION</small>
          <strong>
            {result.savingPercent === null
              ? "N/A"
              : `${result.savingPercent.toFixed(1)}%`}
          </strong>
        </div>

      </div>

      <div className="be-plot">

        <div className="be-plot-heading">

          <div>
            <small>RESOURCE TRAJECTORY</small>
            <h3>Cumulative token consumption</h3>
          </div>

          <button
            onClick={() => setChartVersion(v => v + 1)}
          >
            REPLAY
          </button>

        </div>

        <svg
          key={chartVersion}
          viewBox="0 0 760 370"
          role="img"
          aria-label="Projected cumulative token comparison"
        >

          {[0, .25, .5, .75, 1].map(t => (

            <g key={t}>

              <line
                x1="70"
                x2="720"
                y1={y(plotMax * t)}
                y2={y(plotMax * t)}
                stroke="#ffffff16"
                strokeDasharray="4 5"
              />

              <text
                x="58"
                y={y(plotMax * t) + 4}
                textAnchor="end"
                fill="#a5aa9f"
                fontSize="10"
              >
                {Math.round(plotMax * t).toLocaleString()}
              </text>

            </g>

          ))}

          <path
            d={baselinePath}
            stroke="#bd9aff"
            strokeWidth="3"
            fill="none"
            pathLength="1"
            className="be-line"
          />

          <path
            d={optimizedPath}
            stroke="#ffc247"
            strokeWidth="3"
            fill="none"
            pathLength="1"
            className="be-line"
          />

          {visibleIntersection &&
            intersection !== null && (

            <g>

              <line
                x1={x(intersection)}
                x2={x(intersection)}
                y1={y(scenario.baseline * intersection)}
                y2="310"
                stroke="#ffffff60"
                strokeDasharray="4 5"
              />

              <circle
                cx={x(intersection)}
                cy={y(scenario.baseline * intersection)}
                r="6"
                fill="#ffc247"
                stroke="#10110e"
                strokeWidth="2"
              />

            </g>

          )}

          {[0,.25,.5,.75,1].map(t => (

            <text
              key={t}
              x={x(executions * t)}
              y="330"
              textAnchor="middle"
              fill="#a5aa9f"
              fontSize="11"
            >
              {Math.round(executions * t)}
            </text>

          ))}

          <text
            x="395"
            y="355"
            textAnchor="middle"
            fill="#a5aa9f"
            fontSize="11"
          >
            FUTURE EXECUTIONS
          </text>

        </svg>

        <div className="be-legend">

          <span style={{color:"#bd9aff"}}>
            BASELINE
          </span>

          <span style={{color:"#ffc247"}}>
            OPTIMIZED + OVERHEAD
          </span>

        </div>

      </div>

      <div className="be-verdict">

        <Activity size={23} />

        <div>

          <strong>

            {result.netSaving > 0
              ? "PROJECTED TOKEN SAVINGS"
              : result.netSaving < 0
                ? "OPTIMIZATION OVERHEAD EXCEEDS SAVINGS"
                : "EQUAL PROJECTED TOKEN CONSUMPTION"}

          </strong>

          <p>

            {result.breakEven === null
              ? "Under these fixed assumptions there is no token-saving break-even point."
              : `Projected break-even: ${format(result.breakEven)} executions.`}

          </p>

          {qualityDelta !== null && (

            <p>

              Observed quality difference:
              {" "}{qualityDelta.toFixed(2)} points.

              {qualityDelta < 0
                ? " The optimized approach scored lower."
                : qualityDelta === 0
                  ? " No quality improvement was observed."
                  : " The optimized approach scored higher in the imported experiment."}

            </p>

          )}

        </div>

      </div>

      <AnimatedChart
        title="Projected cumulative token consumption"
        max={Math.max(
          result.baselineTotal,
          result.optimizedTotal,
          1
        )}
        unit=" tokens"
        color="#ffc247"
        vertical
        data={[
          {
            label: "Baseline",
            value: result.baselineTotal,
            color: "#bd9aff"
          },
          {
            label: "Optimized",
            value: result.optimizedTotal,
            color: "#ffc247"
          }
        ]}
      />

      <label className="be-check">

        <input
          type="checkbox"
          checked={priceEnabled}
          onChange={e =>
            setPriceEnabled(e.target.checked)
          }
        />

        Enable illustrative monetary projection

      </label>

      {priceEnabled && (

        <div className="be-price">

          <label>

            ASSUMED BLENDED USD / MILLION TOKENS

            <input
              type="number"
              min="0"
              step="0.01"
              value={blendedPrice}
              onChange={e => {

                const value = Number(e.target.value);

                if (
                  Number.isFinite(value) &&
                  value >= 0 &&
                  value <= 100000
                ) {
                  setBlendedPrice(value);
                }

              }}
            />

          </label>

          <div className="be-metrics">

            <div>
              <small>BASELINE PROJECTED USD</small>
              <strong>
                ${(result.baselineTotal *
                  blendedPrice / 1000000).toFixed(4)}
              </strong>
            </div>

            <div>
              <small>OPTIMIZED PROJECTED USD</small>
              <strong>
                ${(result.optimizedTotal *
                  blendedPrice / 1000000).toFixed(4)}
              </strong>
            </div>

          </div>

          <p>
            Illustrative blended-rate calculation only.
            Actual providers may charge different rates
            for input, output and reasoning tokens.
          </p>

        </div>

      )}

      {repair && (

        <div className="be-repair">

          <small>IMPORTED REPAIR ECONOMICS</small>

          <h3>Recovery overhead.</h3>

          <p>
            {repair.source.toUpperCase()}
            {" / "}{repair.status.toUpperCase()}
          </p>

          <div className="be-metrics">

            <div>
              <small>REPAIR TOKENS</small>
              <strong>{repair.tokens ?? "N/A"}</strong>
            </div>

            <div>
              <small>REPAIR API CALLS</small>
              <strong>{repair.calls}</strong>
            </div>

            <div>
              <small>EVALUATOR CALLS</small>
              <strong>{repair.evaluationCalls}</strong>
            </div>

            <div>
              <small>ELAPSED SECONDS</small>
              <strong>{repair.elapsed}</strong>
            </div>

          </div>

          <AnimatedChart
            title="Observed repair compliance"
            color="#00ffcc"
            max={100}
            unit="%"
            vertical
            data={[
              {
                label: "Before",
                value: repair.before,
                color: "#ff9166"
              },
              {
                label: "After",
                value: repair.after,
                color: "#00ffcc"
              }
            ]}
          />

          <p>
            Repair measurements are reported separately.
            They are not treated as per-run optimization
            savings because the counterfactual cost of
            regeneration has not been measured.
          </p>

        </div>

      )}

      <details>

        <summary>Inspect methodology and assumptions</summary>

        <p>
          Baseline total = executions x baseline tokens.
        </p>

        <p>
          Optimized total = one-time overhead +
          executions x optimized tokens.
        </p>

        <p>
          Break-even is the smallest whole execution count
          where optimized consumption is no greater
          than baseline consumption.
        </p>

        <p>
          Projections assume one reusable optimized prompt,
          constant token averages and comparable tasks.
          Evaluator tokens, failed requests, infrastructure
          and other costs are excluded.
        </p>

        <p>
          Imported means are exploratory observations,
          not guaranteed future consumption.
          Token savings do not establish quality equivalence.
        </p>

      </details>

    </section>

  );
}
