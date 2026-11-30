import { useRef, useState } from "react";
import {
  Archive, Upload, FileJson,
  Trash2, Download, Clock
} from "lucide-react";
import "./EvidenceViewer.css";

type Data = Record<string, unknown>;

interface Evidence {
  id: string;
  filename: string;
  type: string;
  importedAt: string;
  data: Data;
}

interface Metric {
  label: string;
  value: number;
  unit: string;
}

function object(value: unknown): Data {
  return value && typeof value === "object"
    && !Array.isArray(value)
    ? value as Data
    : {};
}

function identify(data: Data, filename: string) {
  const protocol = String(data.protocol ?? "");
  const engine = String(data.engine ?? "");
  const name = filename.toLowerCase();

  if (engine.startsWith("ACRE"))
    return "Adaptive Repair";

  if (protocol.includes("multitask-validation"))
    return "Validation Lab";

  if (protocol.includes("factorial-interaction"))
    return "Interaction Lab";

  if (protocol.includes("three-arm-benchmark"))
    return "Benchmark Lab";

  if (data.mode === "live_local_execution")
    return "Offline Diagnostics";

  if (name.includes("research"))
    return "Research Lab";

  if (name.includes("arena"))
    return "Model Arena";

  return "Experimental Report";
}

function extractMetrics(data: Data): Metric[] {

  const result: Metric[] = [];

  const sources = [
    ["Summary", object(data.summary)],
    ["Metrics", object(data.metrics)],
    ["Quality", object(data.quality)],
    ["Interaction", object(data.interaction)],
    ["Report", data]
  ] as const;

  for (const [section, values] of sources) {

    for (const [key, value] of Object.entries(values)) {

      if (typeof value !== "number" ||
          !Number.isFinite(value)) continue;

      if (!/score|rate|tokens|calls|seconds|elapsed|passes|recovered|compliance|trials|difference|effect|completed|failures/i.test(key))
        continue;

      const unit = /rate|compliance/i.test(key)
        ? "%"
        : /seconds/i.test(key)
          ? "s"
          : /elapsed_ms/i.test(key)
            ? "ms"
            : "";

      result.push({
        label: `${section} / ${key.replaceAll("_", " ")}`,
        value,
        unit
      });
    }
  }

  return result.slice(0, 24);
}

export default function EvidenceViewer() {

  const input = useRef<HTMLInputElement>(null);

  const [reports, setReports] =
    useState<Evidence[]>([]);

  const [active, setActive] = useState("");

  const [error, setError] = useState("");

  const report = reports.find(
    item => item.id === active
  );

  const metrics = report
    ? extractMetrics(report.data)
    : [];

  const rates = metrics.filter(
    metric =>
      metric.unit === "%" &&
      metric.value >= 0 &&
      metric.value <= 100
  );

  async function importReports(files: FileList | null) {

    if (!files) return;

    setError("");

    const imported: Evidence[] = [];
    const rejected: string[] = [];

    for (const file of Array.from(files)) {

      try {

        if (file.size > 10 * 1024 * 1024)
          throw new Error("File exceeds 10 MB");

        const data = JSON.parse(
          await file.text()
        );

        if (!data ||
            typeof data !== "object" ||
            Array.isArray(data))
          throw new Error("Invalid report");

        if (!data.protocol &&
            !data.engine &&
            !data.model &&
            !data.mode)
          throw new Error("Unrecognized report");

        imported.push({
          id: crypto.randomUUID(),
          filename: file.name,
          type: identify(data, file.name),
          importedAt: new Date().toISOString(),
          data
        });

      } catch {

        rejected.push(file.name);

      }
    }

    if (imported.length) {

      setReports(previous =>
        [...previous, ...imported]
      );

      setActive(imported[0].id);

    }

    if (rejected.length)
      setError(
        `Could not import: ${rejected.join(", ")}`
      );

    if (input.current)
      input.current.value = "";
  }

  function remove(id: string) {

    setReports(previous =>
      previous.filter(item => item.id !== id)
    );

    if (active === id)
      setActive("");

  }

  function download() {

    if (!report) return;

    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify(report.data, null, 2)],
        {type: "application/json"}
      )
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = report.filename;
    link.click();

    setTimeout(
      () => URL.revokeObjectURL(url), 1000
    );
  }

  return (

    <section className="evidence-viewer">

      <div className="evidence-header">

        <Archive size={21} />

        <div>
          <small>03 / RECORDED EXPERIMENTS</small>
          <h2>Research evidence.</h2>
        </div>

        <span>OFFLINE ACCESS</span>

      </div>

      <p>
        Inspect previously exported experimental reports
        without repeating expensive model requests.
      </p>

      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        onChange={e => importReports(e.target.files)}
      />

      <button
        className="evidence-upload"
        onClick={() => input.current?.click()}
      >

        <Upload size={23} />

        <strong>Import experimental reports</strong>

        <small>JSON FILES / UP TO 10 MB EACH</small>

      </button>

      {error && (
        <p className="evidence-error" role="alert">
          {error}
        </p>
      )}

      <div className="evidence-library">

        {reports.map(item => (

          <div
            key={item.id}
            className={
              `evidence-file ${active === item.id ? "active" : ""}`
            }
          >

            <button onClick={() => setActive(item.id)}>

              <FileJson size={20} />

              <div>
                <strong>{item.type}</strong>
                <small>{item.filename}</small>
              </div>

            </button>

            <button
              aria-label={`Remove ${item.filename}`}
              onClick={() => remove(item.id)}
            >
              <Trash2 size={15} />
            </button>

          </div>

        ))}

      </div>

      {report && (

        <div className="evidence-content">

          <div className="evidence-recorded">
            <Clock size={15} />
            RECORDED REPORT - NOT A LIVE EXPERIMENT
          </div>

          <h3>{report.type}</h3>

          <p>
            Original report date: {
              String(report.data.created_at ??
                "Not supplied")
            }
          </p>

          <p>
            Model: {
              String(report.data.model ??
                "Not supplied")
            }
          </p>

          <div className="evidence-metrics">

            {metrics.map((metric, index) => (

              <div key={index}>

                <small>{metric.label}</small>

                <strong>
                  {Number(metric.value.toFixed(4))
                    .toLocaleString()}
                  {metric.unit}
                </strong>

              </div>

            ))}

          </div>

          {rates.length > 0 && (

            <div className="evidence-chart">

              <small>RECORDED PERCENTAGE METRICS</small>

              {rates.map((metric, index) => (

                <div
                  className="evidence-chart-row"
                  key={index}
                >

                  <div>
                    <span>{metric.label}</span>
                    <b>{metric.value}%</b>
                  </div>

                  <div className="evidence-track">

                    <i style={{
                      width: `${metric.value}%`
                    }} />

                  </div>

                </div>

              ))}

            </div>

          )}

          <details>

            <summary>Inspect full experimental data</summary>

            <pre>{
              JSON.stringify(report.data, null, 2)
            }</pre>

          </details>

          {Array.isArray(report.data.limitations) && (

            <details>

              <summary>Scientific limitations</summary>

              {report.data.limitations.map(
                (item, index) => (
                  <p key={index}>{String(item)}</p>
                )
              )}

            </details>

          )}

          <button
            className="evidence-export"
            onClick={download}
          >
            <Download size={16} />
            EXPORT ORIGINAL REPORT
          </button>

        </div>

      )}

      <p className="evidence-disclaimer">
        Imported files remain in browser memory for this
        session. Report contents are displayed as supplied
        and are not independently authenticated.
        No external AI requests are made.
      </p>

    </section>
  );
}
