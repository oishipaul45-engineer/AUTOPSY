import { BrainCircuit, ShieldAlert } from "lucide-react";
import "./OfflinePrediction.css";

interface Risk {
  label: string;
  score: number;
  threshold: number;
  flagged: boolean;
  ml_flagged: boolean;
  rule_flagged: boolean;
  detection_source: string;
  evidence_state: string;
  evidence_explanation: string;
  evidence: {
    rule: string;
    explanation: string;
    fragment?: string;
  }[];
}

export interface LocalPrediction {
  status: string;
  inference_ms?: number;
  model_load_ms?: number;
  total_ms: number;
  message?: string;
  external_api_calls: number;
  external_api_tokens: number;
  prediction?: {
    model?: string;
    version: string;
    risks: Risk[];
    disclaimer: string;
    uncertainty: {
      status: string;
      vocabulary_coverage: {
        coverage_percent: number;
      } | null;
      warnings: {
        type: string;
        message: string;
      }[];
      limitations: string[];
    };
  };
}

function readable(value: string) {
  return value.replaceAll("_", " ");
}

export default function OfflinePrediction({
  result
}: {
  result: LocalPrediction;
}) {

  const data = result.prediction;

  if (result.status !== "available" || !data) {

    return (
      <section className="local-prediction">
        <small>LOCAL MACHINE LEARNING</small>
        <h2>AFPM unavailable.</h2>
        <p>{result.message}</p>
        <p>
          Structural analysis and deterministic
          verification remain available.
        </p>
      </section>
    );
  }

  const flagged = data.risks.filter(
    risk => risk.flagged
  );

  const coverage =
    data.uncertainty.vocabulary_coverage
      ?.coverage_percent;

  return (

    <section className="local-prediction">

      <div className="local-prediction-header">

        <BrainCircuit size={22} />

        <div>
          <small>LOCAL MACHINE LEARNING / AFPM V2</small>
          <h2>Local intelligence.</h2>
        </div>

        <span>LOCAL INFERENCE</span>

      </div>

      <p>
        Hybrid prompt risk detection using the
        trained local classifier and deterministic rules.
      </p>

      <div className="local-prediction-metrics">

        {[
          ["Inference time",
            `${result.inference_ms ?? "N/A"} ms`],
          ["Flagged risks",
            `${flagged.length}/${data.risks.length}`],
          ["External calls",
            result.external_api_calls],
          ["Vocabulary coverage",
            coverage === undefined
              ? "N/A"
              : `${coverage}%`]
        ].map(([label, value]) => (

          <div key={label}>

            <small>{label}</small>
            <strong>{value}</strong>

          </div>

        ))}

      </div>

      <small>
        ML SCORE / CLASSIFICATION THRESHOLD
      </small>

      <div className="local-risk-list">

        {data.risks.map(risk => (

          <article
            key={risk.label}
            className={
              `local-risk ${risk.flagged ? "flagged" : ""}`
            }
          >

            <div className="local-risk-heading">

              <strong>{readable(risk.label)}</strong>

              <span>
                {risk.flagged
                  ? risk.detection_source
                  : "NOT FLAGGED"}
              </span>

            </div>

            <div className="local-risk-track">

              <div
                className="local-risk-bar"
                style={{
                  width:
                    `${Math.min(100, Math.max(0, risk.score * 100))}%`
                }}
              />

              <i style={{
                left: `${risk.threshold * 100}%`
              }} />

            </div>

            <div className="local-risk-numbers">

              <span>
                ML score: {(risk.score * 100).toFixed(2)}%
              </span>

              <span>
                Threshold: {(risk.threshold * 100).toFixed(0)}%
              </span>

            </div>

            <small>
              {readable(risk.evidence_state)}
            </small>

            {risk.flagged && (
              <p>{risk.evidence_explanation}</p>
            )}

            {risk.evidence.map((item, index) => (

              <div
                className="local-rule"
                key={index}
              >

                <small>{readable(item.rule)}</small>

                <p>{item.explanation}</p>

                {item.fragment && (
                  <code>{item.fragment}</code>
                )}

              </div>

            ))}

          </article>

        ))}

      </div>

      <div className="local-uncertainty">

        <div>
          <ShieldAlert size={18} />
          <strong>Uncertainty assessment</strong>
        </div>

        <small>
          {readable(data.uncertainty.status)}
        </small>

        {data.uncertainty.warnings.map(
          (warning, index) => (
            <p key={index}>{warning.message}</p>
          )
        )}

        <details>

          <summary>Interpretation and limitations</summary>

          <p>{data.disclaimer}</p>

          {data.uncertainty.limitations.map(
            item => <p key={item}>{item}</p>
          )}

          <p>
            The model was trained on synthetic prompt
            examples. Independent real-world performance
            requires separate human-labelled validation.
          </p>

        </details>

      </div>

    </section>

  );
}
