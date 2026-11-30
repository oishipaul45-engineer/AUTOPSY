import { useState } from "react";
import {
  Activity,
  GitBranch,
  Fingerprint,
  ArrowUpRight,
  Download,
  Copy,
  Check,
  FlaskConical,
  Crosshair
} from "lucide-react";

import type {
  Investigation
} from "../services/autopsy";

import "./InvestigationResults.css";

interface Props {
  investigation: Investigation;
}

const colors = [
  "#1924ff",
  "#7928ff",
  "#00ffcc",
  "#ff5100",
  "#ff79da",
  "#ccff00"
];

export default function InvestigationResults({
  investigation
}: Props) {

  const [selected, setSelected] = useState("BASELINE");
  const [copied, setCopied] = useState(false);

  const active =
    investigation.experiments.find(
      experiment => experiment.id === selected
    ) || investigation.experiments[0];

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(active.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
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
    URL.revokeObjectURL(url);
  }

  return (
    <div className="investigation-results">

      <div className="result-header">
        <div>
          <span className="result-micro">
            CASE FILE / INVESTIGATION
          </span>
          <h2>Evidence<span>.</span></h2>
        </div>

        <button
          className="report-export"
          onClick={exportReport}
          title="Export investigation plan"
        >
          <Download size={17} />
          Export
        </button>
      </div>

      <div className="case-id">
        CASE ID: {investigation.case_id.slice(0, 8)}
        <span>PLAN PREPARED</span>
      </div>

      <div className="result-metrics">

        <div className="result-metric metric-lime">
          <Activity size={20} />
          <strong>
            {String(investigation.experiment_count)
              .padStart(2, "0")}
          </strong>
          <span>EXPERIMENTS</span>
        </div>

        <div className="result-metric metric-cyan">
          <FlaskConical size={20} />
          <strong>
            {String(investigation.planned_model_calls)
              .padStart(2, "0")}
          </strong>
          <span>PLANNED REPLAYS</span>
        </div>

        <div className="result-metric metric-pink">
          <Fingerprint size={20} />
          <strong>00</strong>
          <span>COMPLETED REPLAYS</span>
        </div>

      </div>

      <div className="experiment-tree">

        <div className="result-section-label">
          <GitBranch size={17} />
          EXPERIMENT TOPOLOGY
        </div>

        <p className="tree-description">
          Select any experiment to examine its prompt
          mutation and underlying hypothesis.
        </p>

        <button
          className={
            `baseline-node ${
              selected === "BASELINE" ? "node-active" : ""
            }`
          }
          onClick={() => setSelected("BASELINE")}
        >
          <Crosshair size={21} />
          <div>
            <strong>BASELINE</strong>
            <small>ORIGINAL PROMPT</small>
          </div>
          <ArrowUpRight size={16} />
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
                      ? "node-active"
                      : ""
                  }`
                }
                style={{
                  borderTopColor:
                    colors[i % colors.length]
                }}
                onClick={() => setSelected(exp.id)}
              >
                <div className="node-label">
                  {exp.id}
                  <ArrowUpRight size={13} />
                </div>

                <div className="node-fragment">
                  {exp.fragment}
                </div>

                <span className="node-type">
                  {exp.type.replaceAll("_", " ")}
                </span>

                <span className="node-status">
                  UNTESTED
                </span>
              </button>
          ))}
        </div>

        {investigation.mutation_count === 0 && (
          <div className="no-mutations">
            No candidate phrases were identified by
            the current rule-based mutation engine.
          </div>
        )}

      </div>

      <div className="experiment-inspector">

        <div className="result-section-label">
          <Fingerprint size={17} />
          SPECIMEN INSPECTOR / {active.id}
        </div>

        {active.fragment && (
          <div className="removed-fragment">
            <span>REMOVED INSTRUCTION</span>
            <strong>{active.fragment}</strong>
          </div>
        )}

        <div className="inspector-prompt">
          <div className="inspector-label">
            EXPERIMENT PROMPT

            <button onClick={copyPrompt}>
              {copied
                ? <Check size={15} />
                : <Copy size={15} />}
            </button>
          </div>

          <p>{active.prompt}</p>
        </div>

        <div className="hypothesis-box">
          <span>EXPERIMENTAL HYPOTHESIS</span>

          <p>
            {active.hypothesis ||
              "Establish the reference performance of the original prompt."}
          </p>
        </div>

        <div className="inspector-footer">
          <span>{active.repeats} PLANNED REPEATS</span>
          <span>AWAITING MODEL REPLAY</span>
        </div>

      </div>

      <div className="evidence-notice">
        <Activity size={18} />

        <p>
          The investigation plan is real. No AI model
          has been replayed yet, so these mutations
          are hypotheses, not verified diagnoses.
        </p>
      </div>

    </div>
  );
}
