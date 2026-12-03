import { apiFetch } from "../services/researchAccess";
import { useState } from "react";
import { GitBranch, Activity, Download } from "lucide-react";
import AnimatedChart from "./AnimatedChart";
import "./InteractionLab.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

const LABELS: Record<string, string> = {
  S00: "Core task only",
  S10: "Core + instruction A",
  S01: "Core + instruction B",
  S11: "Core + A + B"
};

interface Condition {
  id: string;
  prompt: string;
  outputs: {
    id: string;
    output: string;
    score: number;
  }[];
  statistics: {
    mean_score: number;
    mean_semantic_score: number;
    mean_compliance: number | null;
    mean_total_tokens: number | null;
    mean_latency: number | null;
    completed_trials: number;
    standard_deviation: number | null;
  };
}

interface Report {
  id: string;
  status: string;
  model: string;
  instruction_a: string;
  instruction_b: string;
  groups: Condition[];
  interaction: {
    classification: string;
    effect: number;
    semantic_effect: number;
    compliance_effect: number | null;
    a_without_b: number;
    a_with_b: number;
    b_without_a: number;
    b_with_a: number;
    paired_mean: number | null;
    paired_standard_deviation: number | null;
    complete_trial_blocks: number;
  };
  paired_trials: {
    trial: number;
    interaction_effect: number;
  }[];
  metrics: {
    generation_attempts: number;
    successful_generations: number;
    evaluation_calls: number;
    observed_generation_tokens: number | null;
    elapsed_seconds: number;
  };
  failures: {
    condition: string;
    trial: number;
    error_type: string;
  }[];
  limitations: string[];
}

export default function InteractionLab() {

  const [core, setCore] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [expected, setExpected] = useState("");
  const [trials, setTrials] = useState(2);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("S11");

  const [report, setReport] =
    useState<Report | null>(null);

  const ready = !loading &&
    [core, a, b, expected].every(
      value => value.trim().length >= 3
    ) &&
    a.trim().toLowerCase() !== b.trim().toLowerCase();

  const number = (value: number | null) =>
    value === null ? "N/A" :
      Number(value.toFixed(2)).toLocaleString();

  const signed = (value: number) =>
    `${value > 0 ? "+" : ""}${number(value)}`;

  const effect = report?.interaction.effect ?? 0;

  const shade = effect < 0
    ? "#ff9166"
    : effect > 0
      ? "#00ffcc"
      : "#e6a0ff";

  const current = report?.groups.find(
    g => g.id === selected
  );

  async function run() {

    setLoading(true);
    setError("");
    setReport(null);

    try {

      const response = await apiFetch(
        `${API}/api/interaction/run`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            core_task: core,
            instruction_a: a,
            instruction_b: b,
            expected_result: expected,
            trials
          }),
          signal: AbortSignal.timeout(600000)
        }
      );

      const data = await response.json();

      if (!response.ok) {

        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Experiment failed."
        );

      }

      setReport(data);
      setSelected("S11");

    } catch (e) {

      setError(
        e instanceof Error
          ? e.message
          : "Experiment failed."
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
    link.download =
      `autopsy-interaction-${report.id}.json`;

    link.click();

    setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );
  }

  return (

    <section className="interaction-panel">

      <div className="interaction-heading">
        <small>
          MODULE 10 / FACTORIAL EXPERIMENTATION
        </small>
        <GitBranch size={30} />
      </div>

      <h2>Everything is connected.</h2>

      <p>
        Isolate two instructions and measure how their
        combination changes response quality.
      </p>

      <label>CORE TASK</label>

      <textarea
        value={core}
        disabled={loading}
        rows={4}
        onChange={e => setCore(e.target.value)}
        placeholder="Enter the base task without instructions A and B..."
      />

      <div className="interaction-input-grid">

        <div>
          <label>FACTOR A / FIRST INSTRUCTION</label>
          <textarea
            value={a}
            disabled={loading}
            rows={4}
            onChange={e => setA(e.target.value)}
            placeholder="Enter instruction A..."
          />
        </div>

        <div>
          <label>FACTOR B / SECOND INSTRUCTION</label>
          <textarea
            value={b}
            disabled={loading}
            rows={4}
            onChange={e => setB(e.target.value)}
            placeholder="Enter instruction B..."
          />
        </div>

      </div>

      <label>FULL TARGET / SHARED SUCCESS CRITERIA</label>

      <textarea
        value={expected}
        disabled={loading}
        rows={4}
        onChange={e => setExpected(e.target.value)}
        placeholder="Describe the complete intended result..."
      />

      <p>
        All four conditions are evaluated against the
        same full target, including instructions A and B.
      </p>

      <div className="interaction-controls">

        <label>TRIALS PER CONDITION</label>

        {[2,3].map(n => (

          <button
            key={n}
            disabled={loading}
            className={
              trials === n ? "active" : ""
            }
            onClick={() => setTrials(n)}
          >
            {n}
          </button>

        ))}

      </div>

      <div className="interaction-design">

        {Object.entries(LABELS).map(([id, label]) => (

          <div key={id}>
            <small>{id}</small>
            <p>{label}</p>
          </div>

        ))}

      </div>

      <p>
        Planned requests:
        {" "}{trials * 4} generations + 1 evaluation
      </p>

      <button
        className="interaction-run"
        disabled={!ready}
        onClick={run}
      >
        <Activity size={19} />

        {loading
          ? "MEASURING INSTRUCTION INTERACTIONS..."
          : "INITIATE FACTORIAL EXPERIMENT"}
      </button>

      {loading && (
        <div className="interaction-loading">
          <i />
        </div>
      )}

      {error && (

        <p
          role="alert"
          className="interaction-error"
        >
          {error}
        </p>

      )}

      {report && (

        <div className="interaction-report">

          <small>
            {report.model}
            {" / "}
            {report.status.toUpperCase()}
          </small>

          <h3>Factorial evidence matrix.</h3>

          <div className="interaction-matrix">

            {report.groups.map(group => (

              <button
                key={group.id}
                className={
                  selected === group.id
                    ? "active" : ""
                }
                style={{
                  background:
                    `rgba(230,160,255,${
                      Math.max(
                        .04,
                        group.statistics.mean_score / 250
                      )
                    })`
                }}
                onClick={() => setSelected(group.id)}
              >

                <small>{group.id}</small>

                <strong>
                  {number(group.statistics.mean_score)}
                </strong>

                <p>{LABELS[group.id]}</p>

                <span>
                  {group.statistics.completed_trials}
                  {" successful trials"}
                </span>

              </button>

            ))}

          </div>

          {current && (

            <div className="interaction-inspector">

              <small>
                SELECTED CONDITION / {current.id}
              </small>

              <h3>{LABELS[current.id]}</h3>

              <pre>{current.prompt}</pre>

              {current.outputs.map(record => (

                <details key={record.id}>

                  <summary>
                    {record.id}
                    {" / SCORE "}
                    {number(record.score)}
                  </summary>

                  <pre>{record.output}</pre>

                </details>

              ))}

            </div>

          )}

          <AnimatedChart
            title="Mean hybrid score by condition"
            color="#e6a0ff"
            max={100}
            unit="/100"
            vertical
            data={report.groups.map(group => ({
              label: group.id,
              value: group.statistics.mean_score
            }))}
          />

          <div className="interaction-effect">

            <small>OBSERVED INTERACTION EFFECT</small>

            <strong style={{color: shade}}>
              {signed(effect)} pts
            </strong>

            <p>
              {report.interaction.classification
                .replaceAll("_", " ")
                .toUpperCase()}
            </p>

            <p>
              S11 - S10 - S01 + S00.
              This measures non-additivity on the
              selected hybrid score scale.
            </p>

          </div>

          <div className="interaction-network">

            <small>INSTRUCTION RELATIONSHIP</small>

            <svg
              viewBox="0 0 600 250"
              role="img"
              aria-label="Measured interaction between instruction A and B"
            >

              <circle
                cx="300" cy="120" r="105"
                fill="none"
                stroke="#e6a0ff15"
                strokeDasharray="4 6"
              />

              <line
                x1="130" y1="120"
                x2="470" y2="120"
                stroke={shade}
                strokeWidth="3"
                pathLength="1"
                className="interaction-edge"
              />

              <circle
                cx="130" cy="120" r="55"
                fill="#14111b"
                stroke="#e6a0ff"
                strokeWidth="2"
                className="interaction-node"
              />

              <circle
                cx="470" cy="120" r="55"
                fill="#14111b"
                stroke="#e6a0ff"
                strokeWidth="2"
                className="interaction-node"
              />

              <text
                x="130" y="129"
                textAnchor="middle"
                fontSize="30"
                fill="#e6a0ff"
              >A</text>

              <text
                x="470" y="129"
                textAnchor="middle"
                fontSize="30"
                fill="#e6a0ff"
              >B</text>

              <rect
                x="240" y="96"
                width="120" height="48"
                rx="4"
                fill="#14111b"
                stroke={shade}
              />

              <text
                x="300" y="126"
                textAnchor="middle"
                fontSize="19"
                fill={shade}
              >
                {signed(effect)}
              </text>

              <text
                x="300" y="220"
                textAnchor="middle"
                fill="#bcb1c9"
                fontSize="11"
              >
                OBSERVED FACTORIAL INTERACTION
              </text>

            </svg>

            <div className="interaction-input-grid">

              <div>
                <small>INSTRUCTION A</small>
                <p>{report.instruction_a}</p>
              </div>

              <div>
                <small>INSTRUCTION B</small>
                <p>{report.instruction_b}</p>
              </div>

            </div>

          </div>

          <div className="interaction-metrics">

            {[
              ["SEMANTIC INTERACTION",
                signed(report.interaction.semantic_effect)],
              ["COMPLIANCE INTERACTION",
                report.interaction.compliance_effect === null
                  ? "N/A"
                  : signed(report.interaction.compliance_effect)],
              ["PAIRED MEAN EFFECT",
                number(report.interaction.paired_mean)],
              ["PAIRED STANDARD DEVIATION",
                number(
                  report.interaction.paired_standard_deviation
                )]
            ].map(([label,value]) => (

              <div key={label}>

                <small>{label}</small>

                <strong>{value}</strong>

              </div>

            ))}

          </div>

          <div className="interaction-table">

            <table>

              <thead>

                <tr>
                  <th>CONDITIONAL EFFECT</th>
                  <th>SCORE CHANGE</th>
                </tr>

              </thead>

              <tbody>

                {[
                  ["A without B", report.interaction.a_without_b],
                  ["A with B", report.interaction.a_with_b],
                  ["B without A", report.interaction.b_without_a],
                  ["B with A", report.interaction.b_with_a]
                ].map(([label,value]) => (

                  <tr key={String(label)}>
                    <td>{label}</td>
                    <td>{signed(Number(value))}</td>
                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          <h3>Repeated experimental blocks.</h3>

          {report.paired_trials.map(row => (

            <div
              className="interaction-trial"
              key={row.trial}
            >

              <span>TRIAL {row.trial}</span>

              <strong
                style={{
                  color: row.interaction_effect < 0
                    ? "#ff9166"
                    : "#00ffcc"
                }}
              >
                {signed(row.interaction_effect)} pts
              </strong>

            </div>

          ))}

          {!report.paired_trials.length && (
            <p>No complete trial blocks available.</p>
          )}

          <div className="interaction-metrics">

            <div>
              <small>SUCCESSFUL GENERATIONS</small>
              <strong>
                {report.metrics.successful_generations}
                /{report.metrics.generation_attempts}
              </strong>
            </div>

            <div>
              <small>OBSERVED GENERATION TOKENS</small>
              <strong>
                {report.metrics.observed_generation_tokens ?? "N/A"}
              </strong>
            </div>

            <div>
              <small>ELAPSED SECONDS</small>
              <strong>
                {number(report.metrics.elapsed_seconds)}
              </strong>
            </div>

            <div>
              <small>COMPLETE TRIAL BLOCKS</small>
              <strong>
                {report.interaction.complete_trial_blocks}
              </strong>
            </div>

          </div>

          {report.failures.map(failure => (

            <p
              className="interaction-error"
              key={`${failure.condition}-${failure.trial}`}
            >
              {failure.condition}
              {" / Trial "}
              {failure.trial}
              {" failed: "}
              {failure.error_type}
            </p>

          ))}

          <details>

            <summary>Scientific methodology and limitations</summary>

            {report.limitations.map(item => (
              <p key={item}>{item}</p>
            ))}

          </details>

          <button
            className="interaction-run"
            onClick={download}
          >

            <Download size={18} />

            EXPORT COMPLETE INTERACTION REPORT

          </button>

        </div>

      )}

    </section>

  );
}
