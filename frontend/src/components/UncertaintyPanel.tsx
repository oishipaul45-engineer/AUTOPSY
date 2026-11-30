import "./UncertaintyPanel.css";

export interface Uncertainty {
  status: string;
  vocabulary_coverage: {
    total_terms: number;
    known_terms: number;
    unknown_terms: number;
    coverage_percent: number;
    unfamiliar_terms: string[];
  } | null;
  near_threshold_labels: string[];
  detector_disagreement_labels: string[];
  explicit_conflict_labels: string[];
  warnings: {
    type: string;
    message: string;
    labels?: string[];
  }[];
  limitations: string[];
}

export default function UncertaintyPanel({
  data
}: {
  data: Uncertainty;
}) {

  const coverage = data.vocabulary_coverage;

  const value = Math.min(
    100,
    Math.max(0, coverage?.coverage_percent ?? 0)
  );

  const explicit =
    data.status === "explicit_conflict_detected";

  const review =
    data.status === "review_recommended";

  const shade = explicit
    ? "#ff9166"
    : review
      ? "#ffc247"
      : "#bd9aff";

  return (

    <section className="uncertainty-panel">

      <small>AFPM / UNCERTAINTY INTELLIGENCE</small>

      <h3>Know the limits.</h3>

      <div
        className="uncertainty-status"
        style={{ borderColor: shade }}
      >
        <strong style={{ color: shade }}>
          {explicit
            ? "EXPLICIT CONTRADICTION DETECTED"
            : review
              ? "REVIEW RECOMMENDED"
              : "NO REVIEW TRIGGER"}
        </strong>

        <p>
          This is an evidence assessment, not a calibrated
          probability of AI failure.
        </p>
      </div>

      <div className="uncertainty-grid">

        <div className="uncertainty-gauge">

          <svg viewBox="0 0 320 165">

            <path
              d="M45 135 A115 115 0 0 1 275 135"
              stroke="#ffffff12"
              strokeWidth="14"
              fill="none"
              strokeLinecap="round"
            />

            {coverage && value > 0 && (
              <path
                className="uncertainty-arc"
                d="M45 135 A115 115 0 0 1 275 135"
                stroke="#bd9aff"
                strokeWidth="14"
                fill="none"
                pathLength="100"
                strokeDasharray={`${value} 100`}
                strokeLinecap="round"
              />
            )}

            <text
              x="160"
              y="106"
              fill="#bd9aff"
              textAnchor="middle"
              fontSize="40"
              fontWeight="700"
            >
              {coverage
                ? `${value.toFixed(1)}%`
                : "N/A"}
            </text>

            <text
              x="160"
              y="130"
              textAnchor="middle"
              fill="#b5a9c5"
              fontSize="10"
            >
              VOCABULARY COVERAGE
            </text>

          </svg>

          <p>
            {coverage
              ? `${coverage.known_terms} of ${coverage.total_terms} terms recognized`
              : "Coverage unavailable"}
          </p>

        </div>

        <div className="uncertainty-metrics">

          <div>
            <small>NEAR-THRESHOLD FLAGS</small>
            <strong>
              {data.near_threshold_labels.length}
            </strong>
          </div>

          <div>
            <small>DETECTOR DISAGREEMENTS</small>
            <strong>
              {data.detector_disagreement_labels.length}
            </strong>
          </div>

          <div>
            <small>EXPLICIT CONFLICT CATEGORIES</small>
            <strong>
              {data.explicit_conflict_labels.length}
            </strong>
          </div>

        </div>

      </div>

      {!!coverage?.unfamiliar_terms.length && (

        <div className="uncertainty-terms">

          <small>TERMS OUTSIDE FITTED VOCABULARY</small>

          <div>
            {coverage.unfamiliar_terms.map(term => (
              <span key={term}>{term}</span>
            ))}
          </div>

        </div>

      )}

      <div className="uncertainty-warnings">

        {data.warnings.map((warning, index) => (

          <article key={index}>

            <small>
              {warning.type.replaceAll("_", " ").toUpperCase()}
            </small>

            <p>{warning.message}</p>

            {!!warning.labels?.length && (
              <p>
                {warning.labels.map(
                  label => label.replaceAll("_", " ")
                ).join(", ")}
              </p>
            )}

          </article>

        ))}

        {!data.warnings.length && (
          <p>No heuristic uncertainty warnings detected.</p>
        )}

      </div>

      <details>

        <summary>Inspect methodology and limitations</summary>

        {data.limitations.map(item => (
          <p key={item}>{item}</p>
        ))}

      </details>

    </section>
  );
}
