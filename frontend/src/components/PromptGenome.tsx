import { apiFetch } from "../services/researchAccess";
import { useState } from "react";
import {
  Network, ScanLine, Download, AlertTriangle
} from "lucide-react";

import {
  ReactFlow,
  Background,
  Controls,
  MiniMap
} from "@xyflow/react";

import type { Node, Edge } from "@xyflow/react";
import type { Investigation } from "../services/autopsy";

import "@xyflow/react/dist/style.css";
import "./PromptGenome.css";

const API = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:8002" : ""));

interface Instruction {
  id: string;
  fragment: string;
  category: string;
  explanation: string;
}

interface Relationship {
  source: string;
  target: string;
  type: string;
  explanation: string;
}

interface Genome {
  prompt: string;
  instructions: Instruction[];
  relationships: Relationship[];
  deterministic_conflicts: {
    message: string;
    instructions: string[];
  }[];
  limitations: string;
}

interface Props {
  prompt: string;
  onPromptChange: (value: string) => void;
  investigation?: Investigation | null;
}

const colors: Record<string, string> = {
  task: "#ccff00",
  audience: "#bd9aff",
  style: "#ff79da",
  constraint: "#00ffcc",
  context: "#809aff",
  format: "#ff9166",
  quality: "#e5ed70",
  other: "#b5b9af"
};

const edgeColors: Record<string, string> = {
  potential_conflict: "#ff5100",
  dependency: "#bd9aff",
  overlap: "#ff79da",
  reinforcement: "#00ffcc"
};

export default function PromptGenome({
  prompt,
  onPromptChange,
  investigation
}: Props) {

  const [genome, setGenome] =
    useState<Genome | null>(null);

  const [selected, setSelected] = useState("");
  const [selectedEdge, setSelectedEdge] =
    useState<Relationship | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {

    setLoading(true);
    setError("");
    setGenome(null);
    setSelectedEdge(null);

    try {

      const response = await apiFetch(
        `${API}/api/genome/analyze`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ prompt }),
          signal: AbortSignal.timeout(120000)
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Genome analysis failed."
        );
      }

      setGenome(data);
      setSelected(data.instructions[0]?.id || "");

    } catch (error) {

      setError(
        error instanceof Error
          ? error.message
          : "Analysis failed."
      );

    } finally {
      setLoading(false);
    }
  }

  const current =
    genome && genome.prompt === prompt.trim();

  const active = genome?.instructions.find(
    node => node.id === selected
  );

  const matchingEvidence =
    active &&
    investigation?.original_prompt.trim() === genome?.prompt
      ? investigation?.evidence.filter(
          item =>
            item.fragment?.trim() === active.fragment.trim()
        ) || []
      : [];

  const nodes: Node[] =
    genome?.instructions.map((item, index) => {

      const angle =
        (index / Math.max(1, genome.instructions.length))
          * Math.PI * 2 - Math.PI / 2;

      const radius = Math.max(
        230,
        genome.instructions.length * 44
      );

      const color = colors[item.category] || "#b5b9af";

      return {
        id: item.id,
        position: {
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius
        },
        data: {
          label: (
            <div className="genome-node">
              <small style={{ color }}>
                {item.category.toUpperCase()}
              </small>
              <strong>{item.fragment}</strong>
            </div>
          )
        },
        style: {
          width: 205,
          padding: 14,
          background: "#201c25",
          color: "#f5f5f0",
          border: `1px solid ${color}`,
          borderRadius: 4,
          boxShadow: selected === item.id
            ? `0 0 24px ${color}60`
            : "none"
        }
      };

    }) || [];

  const edges: Edge[] =
    genome?.relationships.map((item, index) => ({
      id: `relationship-${index}`,
      source: item.source,
      target: item.target,
      animated: item.type === "potential_conflict",
      label: item.type.replaceAll("_", " "),
      style: {
        stroke: edgeColors[item.type],
        strokeWidth: 2,
        strokeDasharray:
          item.type === "potential_conflict" ? "6 5" : undefined
      },
      labelStyle: {
        fill: edgeColors[item.type],
        fontSize: 10
      },
      labelBgStyle: {
        fill: "#10110e",
        fillOpacity: 0.95
      }
    })) || [];

  function exportGenome() {

    if (!genome) return;

    const blob = new Blob(
      [JSON.stringify(genome, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "prompt-genome.json";
    link.click();

    window.setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );
  }

  return (
    <section className="genome-panel">

      <div className="genome-header">
        <span>MODULE 04 / PROMPT GENOME</span>
        <Network size={28} />
      </div>

      <h2>Everything is connected<span>.</span></h2>

      <p className="genome-muted">
        Map the structural relationships hidden inside
        natural-language instructions.
      </p>

      <textarea
        value={prompt}
        onChange={e => onPromptChange(e.target.value)}
        placeholder="Enter a prompt to map its instruction network..."
        rows={5}
        className="genome-input"
      />

      <button
        className="genome-primary"
        disabled={loading || prompt.trim().length < 3}
        onClick={analyze}
      >
        <ScanLine size={18} />
        {loading ? "MAPPING GENOME..." : "MAP PROMPT GENOME"}
      </button>

      {error && <p role="alert">{error}</p>}

      {genome && !current && (
        <p className="genome-muted">
          Prompt changed. Generate a new map.
        </p>
      )}

      {current && genome && (

        <>

          <div className="genome-metrics">
            <div>
              <small>INSTRUCTIONS</small>
              <strong>{nodes.length}</strong>
            </div>

            <div>
              <small>RELATIONSHIPS</small>
              <strong>{edges.length}</strong>
            </div>

            <div>
              <small>POTENTIAL CONFLICTS</small>
              <strong>
                {genome.relationships.filter(
                  r => r.type === "potential_conflict"
                ).length}
              </strong>
            </div>
          </div>

          {genome.deterministic_conflicts.map((item, i) => (
            <div className="genome-warning" key={i}>
              <AlertTriangle size={20} />
              <div>
                <strong>VERIFIED NUMERICAL CONFLICT</strong>
                <p>{item.message}</p>
                <small>{item.instructions.join(" / ")}</small>
              </div>
            </div>
          ))}

          {nodes.length > 0 ? (
            <div className="genome-canvas">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                fitView
                minZoom={0.15}
                maxZoom={2.5}
                nodesDraggable={false}
                nodesConnectable={false}
                onNodeClick={(_, node) => {
                  setSelected(node.id);
                  setSelectedEdge(null);
                }}
                onEdgeClick={(_, edge) => {
                  const index = Number(
                    edge.id.replace("relationship-", "")
                  );
                  setSelectedEdge(
                    genome.relationships[index] || null
                  );
                }}
              >
                <Background gap={22} color="#413444" />
                <Controls showInteractive={false} />
                <MiniMap
                  nodeColor="#bd9aff"
                  maskColor="#10110eaa"
                />
              </ReactFlow>
            </div>
          ) : (
            <p>No valid instruction spans were identified.</p>
          )}

          <div className="genome-legend">
            {Object.entries(edgeColors).map(([type, color]) => (
              <span key={type} style={{ color }}>
                {type.replaceAll("_", " ")}
              </span>
            ))}
          </div>

          {selectedEdge ? (

            <div className="genome-inspector">

              <small>RELATIONSHIP / SEMANTIC HYPOTHESIS</small>

              <h3>
                {selectedEdge.type.replaceAll("_", " ")}
              </h3>

              <p>{selectedEdge.explanation}</p>

              <p className="genome-muted">
                This relationship has not been established
                through a controlled interaction experiment.
              </p>

            </div>

          ) : active && (

            <div className="genome-inspector">

              <small>SELECTED INSTRUCTION</small>

              <h3>{active.fragment}</h3>

              <p>{active.explanation}</p>

              {matchingEvidence.map(item => (
                <div
                  className="genome-measured"
                  key={item.experiment_id}
                >
                  <small>MATCHING EXPERIMENT</small>
                  <strong>
                    {item.impact > 0 ? "+" : ""}
                    {item.impact.toFixed(2)} points
                  </strong>
                  <p>{item.interpretation}</p>
                  <small>
                    {item.repeats} replay(s).
                    Individual instruction impact only.
                  </small>
                </div>
              ))}

            </div>

          )}

          <div className="genome-relations">

            <h3>Relationship register.</h3>

            {genome.relationships.map((item, i) => (
              <button
                key={i}
                onClick={() => setSelectedEdge(item)}
                className="genome-relation"
                style={{
                  borderLeftColor: edgeColors[item.type]
                }}
              >
                <small style={{
                  color: edgeColors[item.type]
                }}>
                  {item.type.replaceAll("_", " ").toUpperCase()}
                </small>
                <p>{item.explanation}</p>
              </button>
            ))}

            {!genome.relationships.length && (
              <p>No semantic relationships identified.</p>
            )}

          </div>

          <button
            className="genome-export"
            onClick={exportGenome}
          >
            <Download size={16} /> Export genome
          </button>

          <p className="genome-muted">
            {genome.limitations}
          </p>

        </>
      )}

    </section>
  );
}
