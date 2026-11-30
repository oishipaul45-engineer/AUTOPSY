import AnimatedChart from "./AnimatedChart";
import "./EvaluatorAgreement.css";

export interface Agreement {
  status: string;
  attempted: number;
  completed: number;
  secondary_models: string[];
  mean_absolute_difference: number | null;
  mean_signed_difference: number | null;
  within_10_points_percent: number | null;
  results: {
    id: string;
    primary_score: number;
    secondary_score: number;
    absolute_difference: number;
    signed_difference: number;
    secondary_model: string;
  }[];
  failures: {
    id: string;
    error_type: string;
    error_code: string;
  }[];
  limitations: string[];
}

export default function EvaluatorAgreement({
  data
}: {
  data: Agreement;
}) {

  return (

    <section className="agreement-panel">

      <small>RESEARCH / CROSS-PROVIDER EVALUATION</small>

      <h3>When intelligence disagrees.</h3>

      <p>
        Compare the primary and secondary evaluators
        without modifying the original research scores.
      </p>

      <div className="agreement-metrics">

        <div>
          <small>COMPLETED SECONDARY REVIEWS</small>
          <strong>
            {data.completed}/{data.attempted}
          </strong>
        </div>

        <div>
          <small>MEAN ABSOLUTE DIFFERENCE</small>
          <strong>
            {data.mean_absolute_difference?.toFixed(2) ?? "N/A"}
          </strong>
        </div>

        <div>
          <small>WITHIN 10 SCORE POINTS</small>
          <strong>
            {data.within_10_points_percent === null
              ? "N/A"
              : `${data.within_10_points_percent}%`}
          </strong>
        </div>

      </div>

      <p>Evaluation status: {data.status.toUpperCase()}</p>

      <div className="agreement-models">

        <small>ACTUAL SECONDARY EVALUATOR MODELS</small>

        {data.secondary_models.map(model => (
          <p key={model}>{model}</p>
        ))}

        {!data.secondary_models.length && (
          <p>No successful secondary evaluation.</p>
        )}

      </div>

      {!!data.results.length && (

        <>

          <AnimatedChart
            title="Primary versus secondary evaluation"
            color="#00ffcc"
            max={100}
            unit="/100"
            vertical
            data={data.results.flatMap((item, index) => [
              {
                label: `R${index + 1} / Primary`,
                value: item.primary_score,
                color: "#bd9aff"
              },
              {
                label: `R${index + 1} / Secondary`,
                value: item.secondary_score,
                color: "#00ffcc"
              }
            ])}
          />

          <AnimatedChart
            title="Absolute evaluator disagreement"
            color="#ffc247"
            max={100}
            unit=" pts"
            data={data.results.map(item => ({
              label: item.id,
              value: item.absolute_difference
            }))}
          />

          <div className="agreement-table">

            <table>
              <thead>
                <tr>
                  <th>RESPONSE</th>
                  <th>PRIMARY</th>
                  <th>SECONDARY</th>
                  <th>GAP</th>
                </tr>
              </thead>

              <tbody>

                {data.results.map(item => (
                  <tr key={item.id}>
                    <td>{item.id}</td>
                    <td>{item.primary_score}</td>
                    <td>{item.secondary_score}</td>
                    <td>{item.absolute_difference}</td>
                  </tr>
                ))}

              </tbody>
            </table>

          </div>

        </>

      )}

      {data.failures.map(item => (

        <div className="agreement-failure" key={item.id}>
          {item.id}: Secondary review unavailable.
          {" / "}{item.error_code}
        </div>

      ))}

      <details>

        <summary>Evaluation limitations</summary>

        {data.limitations.map(item => (
          <p key={item}>{item}</p>
        ))}

      </details>

    </section>

  );
}
