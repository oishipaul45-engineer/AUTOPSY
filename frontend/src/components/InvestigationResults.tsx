import HybridEvidence from "./HybridEvidence";
import { useState } from "react";
import {
  Activity, GitBranch, Fingerprint,
  ArrowUpRight, Download, Copy,
  Check, FlaskConical, Crosshair,
  ChevronDown, AlertCircle
} from "lucide-react";

import type {
  Investigation,
  Experiment
} from "../services/autopsy";

import "./InvestigationResults.css";
import "./LiveEvidence.css";

interface Props {
  investigation: Investigation;
}

function formatScore(value?: number | null) {
  return typeof value !== "number" ? "--" : value.toFixed(2);
}

function signed(value: number) {
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

const palette = [
  "#ccff00",
  "#00ffcc",
  "#ff5100",
  "#ff79da",
  "#bd9aff",
  "#809aff"
];

export default function InvestigationResults({
  investigation
}: Props) {

  const [selected, setSelected] = useState(
    investigation.best_experiment_id || "BASELINE"
  );

  const [tab, setTab] = useState<
    "dna" | "experiments" | "responses"
  >("dna");

  const [copied, setCopied] = useState("");
  const [repeat, setRepeat] = useState(0);

  const baseline = investigation.experiments.find(
    exp => exp.id === "BASELINE"
  ) || investigation.experiments[0];

  const active = investigation.experiments.find(
    exp => exp.id === selected
  ) || baseline;

  const completed = investigation.status === "completed";

  function selectExperiment(id: string) {
    setSelected(id);
    setRepeat(0);
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);

      window.setTimeout(
        () => setCopied(""), 1500
      );
    } catch {
      setCopied("failed");
    }
  }

  function exportReport() {
    const blob = new Blob(
      [JSON.stringify(investigation, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download =
      `autopsy-${investigation.case_id}.json`;

    link.click();

    window.setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );
  }

  function renderDNA() {
    const original = investigation.original_prompt;

    const matches = investigation.evidence
      .filter(item => item.fragment)
      .map(item => ({
        ...item,
        start: original.indexOf(item.fragment!)
      }))
      .filter(item => item.start >= 0)
      .sort((a, b) => a.start - b.start);

    const elements = [];
    let position = 0;

    for (const item of matches) {
      if (item.start < position) continue;

      elements.push(
        <span key={`text-${position}`}>
          {original.slice(position, item.start)}
        </span>
      );

      elements.push(
        <button
          key={item.experiment_id}
          className={
            `dna-fragment ${
              item.impact > 0
                ? "impact-positive"
                : item.impact < 0
                  ? "impact-negative"
                  : "impact-neutral"
            } ${
              selected === item.experiment_id
                ? "dna-selected"
                : ""
            }`
          }
          aria-pressed={
            selected === item.experiment_id
          }
          onClick={() => selectExperiment(
            item.experiment_id
          )}
          title={
            `Tested change impact: ${signed(item.impact)} points`
          }
        >
          {item.fragment}
        </button>
      );

      position =
        item.start + item.fragment!.length;
    }

    elements.push(
      <span key="remaining">
        {original.slice(position)}
      </span>
    );

    return elements;
  }

  function responsePanel(
    exp: Experiment,
    label: string
  ) {
    const replay = exp.outputs?.[repeat];

    return (
      <article className="live-response">
        <div className="live-response-label">
          <span>{label}</span>
          <strong>
            {formatScore(replay?.score)}
          </strong>
        </div>

        <div className="response-content">
          {replay?.output || "No response recorded."}
        </div>

        <HybridEvidence
  validation={replay?.validation}
  aiScore={replay?.ai_score}
  semanticScore={replay?.semantic_score}
  hybridScore={replay?.hybrid_score}
/>

{replay?.evaluation && (
          <>
            <div className="evaluation-scores">
              {[
                ["Relevance", replay.evaluation.relevance],
                ["Clarity", replay.evaluation.clarity],
                ["Completeness", replay.evaluation.completeness],
                ["Adherence", replay.evaluation.adherence]
              ].map(([name, value]) => (
                <div
                  className="evaluation-score"
                  key={name}
                >
                  <div>
                    <span>{name}</span>
                    <strong>{value}</strong>
                  </div>
                  <div className="evaluation-track">
                    <i style={{
                      width: `${value}%`
                    }} />
                  </div>
                </div>
              ))}
            </div>

            <p className="evaluation-explanation">
              {replay.evaluation.explanation}
            </p>
          </>
        )}
      </article>
    );
  }

  return (
    <div className="investigation-results">

      <div className="result-header">
        <div>
          <span className="result-micro">
            AUTOPSY / CASE FILE
          </span>

          <h2>Evidence<span>.</span></h2>
        </div>

        <button
          className="report-export"
          onClick={exportReport}
        >
          <Download size={17} /> Export
        </button>
      </div>

      <div className="case-id">
        CASE / {investigation.case_id.slice(0, 8)}
        <span>
          {completed ? "COMPLETED" : "PREPARED"}
        </span>
      </div>

      <div className="live-model">
        <Activity size={16} />
        {investigation.actual_model || investigation.model}
        <span>
          {investigation.completed_model_calls || 0}
          {" / "}
          {investigation.planned_model_calls} REPLAYS
        </span>
      </div>

      <div className="result-metrics">
        <div className="result-metric metric-lime">
          <Crosshair size={20} />
          <strong>
            {formatScore(investigation.baseline_score)}
          </strong>
          <span>BASELINE SCORE</span>
        </div>

        <div className="result-metric metric-cyan">
          <FlaskConical size={20} />
          <strong>
            {formatScore(investigation.best_score)}
          </strong>
          <span>BEST TESTED SCORE</span>
        </div>

        <div className="result-metric metric-pink">
          <Fingerprint size={20} />
          <strong>
            {investigation.improvement === undefined
              ? "--"
              : signed(investigation.improvement)}
          </strong>
          <span>POINT DIFFERENCE</span>
        </div>
      </div>

      <div className="evidence-tabs">
        <button
          className={tab === "dna" ? "active" : ""}
          onClick={() => setTab("dna")}
        >
          <Fingerprint size={15} /> Prompt DNA
        </button>

        <button
          className={tab === "experiments" ? "active" : ""}
          onClick={() => setTab("experiments")}
        >
          <GitBranch size={15} /> Experiments
        </button>

        <button
          className={tab === "responses" ? "active" : ""}
          onClick={() => setTab("responses")}
        >
          <Activity size={15} /> Responses
        </button>
      </div>

      {tab === "dna" && (
        <div className="live-tab-content">

          <div className="dna-panel">
            <div className="result-section-label">
              <Fingerprint size={19} />
              01 / PROMPT DNA
            </div>

            <h3>Language under inspection.</h3>

            <div className="dna-text">
              {renderDNA()}
            </div>

            <div className="dna-legend">
              <span>
                <i className="legend-positive" />
                Change improved
              </span>
              <span>
                <i className="legend-negative" />
                Change degraded
              </span>
              <span>
                <i className="legend-neutral" />
                No change
              </span>
            </div>
          </div>

          <div className="spectrum-panel">
            <div className="result-section-label">
              <Activity size={18} />
              02 / IMPACT SPECTRUM
            </div>

            <h3>What changed?</h3>

            <p className="live-muted">
              Score difference after changing each
              instruction. Scale: -100 to +100 points.
            </p>

            {investigation.evidence.map(item => (
              <button
                key={item.experiment_id}
                className={
                  `spectrum-row ${
                    selected === item.experiment_id
                      ? "spectrum-active" : ""
                  }`
                }
                onClick={() =>
                  selectExperiment(item.experiment_id)
                }
              >
                <div className="spectrum-label">
                  <span>{item.fragment}</span>

                  <strong className={
                    item.impact >= 0
                      ? "positive-text"
                      : "negative-text"
                  }>
                    {signed(item.impact)}
                  </strong>
                </div>

                <div className="spectrum-track">
                  <div className="spectrum-zero" />

                  <div
                    className={
                      `spectrum-bar ${
                        item.impact >= 0
                          ? "positive-bar"
                          : "negative-bar"
                      }`
                    }
                    style={{
                      width: `${Math.min(
                        50,
                        Math.abs(item.impact) / 2
                      )}%`,

                      left: item.impact >= 0
                        ? "50%"
                        : `${50 - Math.min(
                            50,
                            Math.abs(item.impact) / 2
                          )}%`
                    }}
                  />
                </div>

                <div className="spectrum-axis" aria-hidden="true"><span>-100</span><span>0</span><span>+100</span></div>
                <small>{item.interpretation}</small>
              </button>
            ))}

            {!investigation.evidence.length && (
              <p className="live-muted">
                No isolated mutation evidence recorded.
              </p>
            )}
          </div>

          <div className="selected-specimen">
            <div className="result-section-label">
              SELECTED SPECIMEN / {active.id}
            </div>

            <h3>
              {active.fragment || "Original prompt"}
            </h3>

            <div className="specimen-metrics">
              <div>
                <small>MEAN SCORE</small>
                <strong>
                  {formatScore(active.average_score)}
                </strong>
              </div>

              <div>
                <small>OBSERVED IMPACT</small>
                <strong>
                  {active.impact === undefined
                    ? "--"
                    : signed(active.impact)}
                </strong>
              </div>
            </div>

            <button
              className="live-outline"
              onClick={() => setTab("responses")}
            >
              Inspect actual responses
              <ArrowUpRight size={17} />
            </button>
          </div>
        </div>
      )}

      {tab === "experiments" && (
        <div className="live-tab-content">

          <div className="experiment-tree">
            <div className="result-section-label">
              <GitBranch size={18} />
              EXPERIMENT TOPOLOGY
            </div>

            <p className="tree-description">
              Select a branch to inspect the actual
              experiment and its measured outcome.
            </p>

            <button
              className={
                `baseline-node ${
                  selected === "BASELINE"
                    ? "node-active" : ""
                }`
              }
              onClick={() =>
                selectExperiment("BASELINE")
              }
            >
              <Crosshair size={22} />

              <div>
                <strong>BASELINE</strong>
                <small>
                  SCORE {formatScore(baseline.average_score)}
                </small>
              </div>

              <ArrowUpRight size={17} />
            </button>

            <div className="tree-connector">
              <span />
            </div>

            <div className="experiment-nodes">
              {investigation.experiments
                .filter(exp => exp.id !== "BASELINE")
                .map((exp, i) => (
                  <button
                    key={exp.id}
                    className={
                      `experiment-node ${
                        selected === exp.id
                          ? "node-active" : ""
                      }`
                    }
                    style={{
                      borderTopColor:
                        palette[i % palette.length]
                    }}
                    onClick={() =>
                      selectExperiment(exp.id)
                    }
                  >
                    <div className="node-label">
                      {exp.id}
                      <ArrowUpRight size={13} />
                    </div>

                    <div className="node-fragment">
                      {exp.fragment || (exp.id === "RECONSTRUCTION" ? "Combined reconstruction" : exp.type)}
                    </div>

                    <strong className="node-live-score">
                      {formatScore(exp.average_score)}
                    </strong>

                    <span className="node-status">
                      {exp.status.toUpperCase()}
                    </span>
                  </button>
                ))}
            </div>
          </div>

          <div className="experiment-inspector">
            <div className="result-section-label">
              SPECIMEN / {active.id}
            </div>

            {active.fragment && (
              <div className="removed-fragment">
                <span>TESTED INSTRUCTION</span>
                <strong>{active.fragment}</strong>
                {active.replacement && <p>Replacement: {active.replacement}</p>}
              </div>
            )}

            <div className="inspector-prompt">
              <div className="inspector-label">
                TESTED PROMPT

                <button
                  aria-label="Copy tested prompt"
                  onClick={() =>
                    copyText(active.prompt, "active")
                  }
                >
                  {copied === "active"
                    ? <Check size={15} />
                    : <Copy size={15} />}
                </button>
              </div>

              <p>{active.prompt}</p>
            </div>

            <div className="hypothesis-box">
              <span>HYPOTHESIS</span>

              <p>
                {active.hypothesis ||
                  "Establish original prompt performance."}
              </p>
            </div>

            <p className="live-muted">
              {active.repeats} repeat(s).
              {" "}
              {active.repeats > 1
                ? `Score standard deviation: ${
                    formatScore(active.score_variation)
                  }`
                : "Score variability cannot be estimated from one repeat."}
            </p>
          </div>
        </div>
      )}

      {tab === "responses" && (
        <div className="live-tab-content">

          <div className="response-controls">
            <label>
              COMPARE EXPERIMENT
              <select
                value={selected}
                onChange={e =>
                  selectExperiment(e.target.value)
                }
              >
                {investigation.experiments.map(exp => (
                  <option key={exp.id} value={exp.id}>
                    {exp.id} - {exp.fragment || "Baseline"}
                  </option>
                ))}
              </select>
            </label>

            <label>
              REPLAY
              <select
                value={repeat}
                onChange={e =>
                  setRepeat(Number(e.target.value))
                }
              >
                {Array.from({
                  length: Math.max(
                    1, active.outputs?.length || 0
                  )
                }, (_, i) => (
                  <option key={i} value={i}>
                    Replay {i + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="live-comparison">
            {responsePanel(baseline, "BASELINE")}
            {responsePanel(active, active.id)}
          </div>

          {investigation.failed_output && (
            <details className="previous-output">
              <summary>
                User-supplied failed output
                <ChevronDown size={16} />
              </summary>

              <p>{investigation.failed_output}</p>

              <small>
                Historical context, not a scored replay.
              </small>
            </details>
          )}
        </div>
      )}

      {investigation.best_tested_prompt && (
        <div className="best-prompt-panel">
          <div className="best-prompt-label">
            <Check size={18} />
            BEST TESTED PROMPT
          </div>

          <h3>Rebuild with evidence.</h3>

          <p>{investigation.best_tested_prompt}</p>

          <button
            className="best-copy-button"
            onClick={() => copyText(
              investigation.best_tested_prompt!,
              "best"
            )}
          >
            {copied === "best" ? "Copied" : "Copy prompt"}
            {copied === "best"
              ? <Check size={17} />
              : <Copy size={17} />}
          </button>
        </div>
      )}

      {copied === "failed" && (
        <p className="live-muted">
          Clipboard access unavailable.
          Select and copy the text manually.
        </p>
      )}

      <div className="evidence-notice">
        <AlertCircle size={20} />

        <p>
          {investigation.limitations ||
            "No verified conclusions are available."}
        </p>
      </div>

    </div>
  );
}

