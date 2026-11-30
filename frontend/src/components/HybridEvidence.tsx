import AnimatedChart from "./AnimatedChart";
import "./HybridEvidence.css";

export interface ValidationCheck {
  instruction: string;
  actual: string | number | null;
  passed: boolean | null;
  applicable: boolean;
}

export interface Validation {
  word_count: number;
  character_count: number;
  compliance_score: number | null;
  truncated: boolean;
  finish_reason: string;
  passed_checks: number;
  total_checks: number;
  checks: ValidationCheck[];
  conflicts: { message: string }[];
}

interface Props {
  validation?: Validation;
  aiScore?: number;
  semanticScore?: number;
  hybridScore?: number;
}

export default function HybridEvidence({
  validation,
  aiScore,
  semanticScore,
  hybridScore
}: Props) {

  if (!validation) {
    return null;
  }

  return (
    <section className="hybrid-panel">

      <div className="hybrid-label">
        HYBRID / DETERMINISTIC VERIFICATION
      </div>

      <h3>Facts, not guesses.</h3>

      <div className="hybrid-stats">
        <div>
          <small>WORDS</small>
          <strong>{validation.word_count}</strong>
        </div>

        <div>
          <small>CHARACTERS</small>
          <strong>{validation.character_count}</strong>
        </div>

        <div>
          <small>COMPLIANCE</small>
          <strong>
            {validation.compliance_score === null
              ? "N/A"
              : `${validation.compliance_score}%`}
          </strong>
        </div>
      </div>

      {validation.checks.map((check, index) => (
        <div className="hybrid-check" key={index}>

          <div>
            <strong>{check.instruction}</strong>

            <small>
              Measured: {String(check.actual)}
            </small>
          </div>

          <span className={
            check.passed === null
              ? "hybrid-neutral"
              : check.passed
                ? "hybrid-pass"
                : "hybrid-fail"
          }>
            {check.passed === null
              ? "CONFLICT"
              : check.passed ? "PASS" : "FAIL"}
          </span>
        </div>
      ))}

      {!validation.checks.length && (
        <p className="hybrid-muted">
          No supported explicit constraints detected.
          Semantic evaluation is used.
        </p>
      )}

      {validation.conflicts.map((conflict, index) => (
        <div className="hybrid-warning" key={index}>
          {conflict.message}
        </div>
      ))}

      {validation.truncated && (
        <div className="hybrid-warning">
          OUTPUT TRUNCATED: Maximum token limit reached.
        </div>
      )}

      
      <AnimatedChart
        title="Evidence score composition"
        color="#ccff00"
        max={100}
        unit="/100"
        data={[
          {
            label: "AI rubric",
            value: aiScore ?? null,
            color: "#bd9aff"
          },
          {
            label: "Semantic quality",
            value: semanticScore ?? null,
            color: "#00ffcc"
          },
          {
            label: "Deterministic compliance",
            value: validation.compliance_score,
            color: "#ffc247"
          },
          {
            label: "Hybrid evidence",
            value: hybridScore ?? null,
            color: "#ccff00"
          }
        ]}
      />
    
<div className="hybrid-breakdown">

        <small>SCORE BREAKDOWN</small>

        <div>
          <span>Original AI rubric</span>
          <strong>{aiScore ?? "--"}</strong>
        </div>

        <div>
          <span>Semantic quality</span>
          <strong>{semanticScore ?? "--"}</strong>
        </div>

        <div>
          <span>Deterministic compliance</span>
          <strong>
            {validation.compliance_score ?? "N/A"}
          </strong>
        </div>

        <div className="hybrid-final">
          <span>FINAL EVIDENCE SCORE</span>
          <strong>{hybridScore ?? "--"}</strong>
        </div>

      </div>

      <p className="hybrid-muted">
        Supported constraints are verified using Python.
        Semantic quality remains AI-assisted.
        Word count uses whitespace-separated units.
      </p>

    </section>
  );
}
