import { useEffect, useState } from "react";
import { Gauge, Upload, Zap, Download } from "lucide-react";
import "./EfficiencyObservatory.css";

interface Trial {
  score: number;
  latency_seconds: number;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  validation?: {
    truncated?: boolean;
    compliance_score?: number | null;
  };
}

interface Group {
  id: string;
  outputs: Trial[];
}

interface Report {
  id: string;
  model: string;
  groups: Group[];
}

function average(values: (number | null | undefined)[]) {
  const valid = values.filter(
    (v): v is number =>
      typeof v === "number" && Number.isFinite(v)
  );

  return valid.length
    ? valid.reduce((a, b) => a + b, 0) / valid.length
    : null;
}

function savings(a: number | null, b: number | null) {
  return a !== null && b !== null && a > 0
    ? (a - b) / a * 100
    : null;
}

function format(value: number | null, digits = 2) {
  return value === null ? "N/A" : value.toFixed(digits);
}

function analyze(group: Group) {
  const outputs = group.outputs;

  const score = average(outputs.map(r => r.score));
  const total = average(outputs.map(r => r.total_tokens));

  return {
    trials: outputs.length,
    score,
    input: average(outputs.map(r => r.input_tokens)),
    output: average(outputs.map(r => r.output_tokens)),
    total,
    latency: average(outputs.map(r => r.latency_seconds)),
    compliance: average(
      outputs.map(r => r.validation?.compliance_score)
    ),
    truncated: outputs.filter(
      r => r.validation?.truncated === true
    ).length,
    truncationKnown: outputs.filter(
      r => typeof r.validation?.truncated === "boolean"
    ).length,
    scorePerThousandTokens:
      score !== null && total !== null && total > 0
        ? score / total * 1000
        : null
  };
}

function parseReport(value: unknown): Report {

  if (!value || typeof value !== "object") {
    throw new Error("Invalid research report.");
  }

  const report = value as Report;

  if (
    typeof report.id !== "string" ||
    typeof report.model !== "string" ||
    !Array.isArray(report.groups) ||
    report.groups.length !== 2
  ) {
    throw new Error("Import an AUTOPSY Research Laboratory report.");
  }

  for (const group of report.groups) {

    if (
      typeof group.id !== "string" ||
      !Array.isArray(group.outputs) ||
      !group.outputs.length
    ) {
      throw new Error("Missing experimental trial data.");
    }

    for (const trial of group.outputs) {

      if (
        !trial ||
        !Number.isFinite(trial.score) ||
        trial.score < 0 ||
        trial.score > 100 ||
        !Number.isFinite(trial.latency_seconds) ||
        trial.latency_seconds < 0
      ) {
        throw new Error("Invalid score or latency data.");
      }
    }
  }

  if (
    report.groups[0].id !== "CONTROL" ||
    report.groups[1].id !== "EXPERIMENTAL"
  ) {
    throw new Error("Expected control and experimental groups.");
  }

  return report;
}

function GaugeRing({
  title, value, color
}: {
  title: string;
  value: number | null;
  color: string;
}) {

  const extent = Math.min(
    100, Math.max(0, Math.abs(value ?? 0))
  );

  const shade = value !== null && value < 0
    ? "#ff9166" : color;

  return (
    <div className="eff-ring-card">

      <svg viewBox="0 0 180 180">

        <circle
          cx="90" cy="90" r="70"
          fill="none"
          stroke="#ffffff12"
          strokeWidth="9"
        />

        <circle
          className="eff-ring-progress"
          cx="90" cy="90" r="70"
          fill="none"
          stroke={shade}
          strokeWidth="9"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={`${extent} 100`}
          transform="rotate(-90 90 90)"
        />

        <text
          x="90" y="88"
          fill={shade}
          textAnchor="middle"
          fontSize="28"
          fontWeight="700"
        >
          {value === null ? "N/A" : `${value.toFixed(1)}%`}
        </text>

        <text
          x="90" y="108"
          fill="#9aafa0"
          fontSize="9"
          textAnchor="middle"
        >
          {value === null
            ? "NO DATA"
            : value < 0 ? "RESOURCE INCREASE" : "SAVINGS"}
        </text>

      </svg>

      <h4>{title}</h4>

    </div>
  );
}

function ComparisonChart({
  title, control, experimental, unit = ""
}: {
  title: string;
  control: number | null;
  experimental: number | null;
  unit?: string;
}) {

  const maximum = Math.max(
    1, control ?? 0, experimental ?? 0
  );

  return (
    <div className="eff-chart">

      <h4>{title}</h4>

      <div className="eff-vertical-plot">

        {[
          { name: "CONTROL", value: control },
          { name: "EXPERIMENTAL", value: experimental }
        ].map((item, index) => (

          <div className="eff-column-group" key={item.name}>

            <div
              className="eff-column"
              style={{
                height: `${Math.max(
                  0, (item.value ?? 0) / maximum * 100
                )}%`,
                background: index === 0
                  ? "linear-gradient(0deg,#38413a,#adb8ae)"
                  : "linear-gradient(0deg,#146a3c,#6aff9f)",
                animationDelay: `${index * 180}ms`
              }}
            >

              <strong className="eff-column-value">
                {format(item.value)}{item.value !== null ? unit : ""}
              </strong>

            </div>

            <span>{item.name}</span>

          </div>

        ))}

      </div>

    </div>
  );
}

export default function EfficiencyObservatory() {

  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {

    function receive(event: Event) {

      try {
        const data = (event as CustomEvent).detail;

        setReport(parseReport(data));
        setVersion(v => v + 1);
        setError("");

      } catch (e) {

        setError(e instanceof Error ? e.message : "Invalid report.");
      }
    }

    window.addEventListener("autopsy:research-complete", receive);

    return () => {
      window.removeEventListener(
        "autopsy:research-complete", receive
      );
    };

  }, []);

  async function importReport(file?: File) {

    if (!file) return;

    try {
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("Report exceeds the 10 MB import limit.");
      }

      const data = JSON.parse(await file.text());

      setReport(parseReport(data));
      setVersion(v => v + 1);
      setError("");

    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Import failed."
      );
    }
  }

  const a = report ? analyze(report.groups[0]) : null;
  const b = report ? analyze(report.groups[1]) : null;

  const outputSavings = a && b
    ? savings(a.output, b.output) : null;

  const totalSavings = a && b
    ? savings(a.total, b.total) : null;

  const latencySavings = a && b
    ? savings(a.latency, b.latency) : null;

  const qualityChange =
    a && b && a.score !== null && b.score !== null
      ? b.score - a.score : null;

  function exportReport() {

    if (!report || !a || !b) return;

    const data = {
      source_report_id: report.id,
      model: report.model,
      control: a,
      experimental: b,
      output_token_savings_percent: outputSavings,
      total_token_savings_percent: totalSavings,
      latency_savings_percent: latencySavings,
      hybrid_score_change: qualityChange,
      limitations: [
        "Descriptive metrics from successful trials.",
        "Token efficiency is not monetary cost.",
        "Evaluation scores are AI-assisted.",
        "Shorter responses are not necessarily better."
      ]
    };

    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify(data, null, 2)],
        { type: "application/json" }
      )
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = `autopsy-efficiency-${report.id}.json`;
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (

    <section className="eff-observatory">

      <div className="eff-heading">
        <span>MODULE 07 / EFFICIENCY OBSERVATORY</span>
        <Gauge size={32} />
      </div>

      <h2>Less waste.<br />More intelligence<span>.</span></h2>

      <p className="eff-muted">
        Measure the relationship between prompt design,
        response quality and computational resources.
      </p>

      <div className="eff-source">

        <div>
          <small>EXPERIMENTAL DATA SOURCE</small>
          <strong>
            {report
              ? "Research dataset connected"
              : "Awaiting research evidence"}
          </strong>
          <p>
            Run Research Laboratory or import an existing
            research JSON report.
          </p>
        </div>

        <label className="eff-upload">
          <Upload size={17} />
          IMPORT REPORT
          <input
            type="file"
            accept=".json,application/json"
            onChange={e => {
              void importReport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>

      </div>

      {error && (
        <p className="eff-error" role="alert">{error}</p>
      )}

      {!report && (
        <div className="eff-empty">
          <Zap size={32} />
          <h3>No experimental evidence yet.</h3>
          <p>
            Resource analytics will appear automatically
            after a successful research experiment.
          </p>
          <small>ZERO ADDITIONAL AI REQUESTS</small>
        </div>
      )}

      {report && a && b && (

        <div className="eff-results">

          <div className="eff-result-heading">
            <small>RESOURCE ANALYSIS / {report.model}</small>

            <button
              type="button"
              onClick={() => setVersion(v => v + 1)}
            >
              REPLAY ANIMATIONS
            </button>
          </div>

          <div key={version}>

            <div className="eff-ring-grid">

              <GaugeRing
                title="Output token savings"
                value={outputSavings}
                color="#6aff9f"
              />

              <GaugeRing
                title="Total token savings"
                value={totalSavings}
                color="#ccff00"
              />

              <GaugeRing
                title="Latency reduction"
                value={latencySavings}
                color="#00d9ff"
              />

            </div>

            <div className="eff-kpis">

              <div>
                <small>HYBRID SCORE CHANGE</small>
                <strong>
                  {qualityChange !== null && qualityChange > 0 ? "+" : ""}
                  {format(qualityChange)}
                </strong>
              </div>

              <div>
                <small>TRUNCATED OUTPUTS</small>
                <strong>
                  {a.truncationKnown ? a.truncated : "N/A"}
                  {" → "}
                  {b.truncationKnown ? b.truncated : "N/A"}
                </strong>
              </div>

              <div>
                <small>SUCCESSFUL TRIALS</small>
                <strong>{a.trials + b.trials}</strong>
              </div>

            </div>

            <div className="eff-chart-grid">

              <ComparisonChart
                title="Output token consumption"
                control={a.output}
                experimental={b.output}
              />

              <ComparisonChart
                title="Total token consumption"
                control={a.total}
                experimental={b.total}
              />

              <ComparisonChart
                title="Generation latency"
                control={a.latency}
                experimental={b.latency}
                unit="s"
              />

              <ComparisonChart
                title="Hybrid response quality"
                control={a.score}
                experimental={b.score}
                unit="/100"
              />

            </div>

          </div>

          <div className="eff-table">

            <h3>Resource comparison matrix</h3>

            <table>

              <thead>
                <tr>
                  <th>METRIC</th>
                  <th>CONTROL</th>
                  <th>EXPERIMENTAL</th>
                </tr>
              </thead>

              <tbody>

                {[
                  ["Input tokens", a.input, b.input],
                  ["Output tokens", a.output, b.output],
                  ["Total tokens", a.total, b.total],
                  ["Latency (s)", a.latency, b.latency],
                  ["Hybrid score", a.score, b.score],
                  ["Compliance (%)", a.compliance, b.compliance],
                  [
                    "Score per 1,000 total tokens",
                    a.scorePerThousandTokens,
                    b.scorePerThousandTokens
                  ]
                ].map(([label, x, y]) => (

                  <tr key={String(label)}>
                    <td>{label}</td>
                    <td>{format(x as number | null)}</td>
                    <td>{format(y as number | null)}</td>
                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          <div className="eff-insight">

            <small>OBSERVED EFFICIENCY ASSESSMENT</small>

            <h3>
              {qualityChange !== null &&
               qualityChange >= 0 &&
               totalSavings !== null &&
               totalSavings > 0
                ? "Higher or equal quality. Lower token consumption."
                : "Inspect the quality-resource trade-off."}
            </h3>

            <p>
              Efficiency metrics summarize successful trials,
              not the entire experiment's API consumption.
              Evaluator tokens are excluded. Shorter responses
              are not automatically better, and token savings
              do not establish monetary savings.
            </p>

            <p>
              Deterministic compliance:
              {" "}{format(a.compliance)}%
              {" → "}{format(b.compliance)}%.
              Always inspect constraint failures before
              declaring an optimization successful.
            </p>

          </div>

          <button
            className="eff-export"
            onClick={exportReport}
          >
            <Download size={18} />
            EXPORT EFFICIENCY REPORT
          </button>

        </div>

      )}

    </section>

  );
}
