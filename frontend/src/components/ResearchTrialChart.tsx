import { useEffect, useRef, useState } from "react";
import "./ResearchTrialChart.css";

interface Group {
  id: string;
  outputs: {
    repeat: number;
    score: number;
  }[];
}

export default function ResearchTrialChart({
  groups,
  trials
}: {
  groups: Group[];
  trials: number;
}) {

  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="rtc-panel" ref={ref}>

      <div className="rtc-heading">
        <div>
          <small>RESEARCH / TRIAL SCORE DISTRIBUTION</small>
          <h3>Performance across trials.</h3>
        </div>

        <button
          type="button"
          onClick={() => {
            setVisible(true);
            setVersion(v => v + 1);
          }}
        >
          REPLAY
        </button>
      </div>

      <div className="rtc-layout">

        <div className="rtc-axis">
          {[100, 75, 50, 25, 0].map(n => (
            <span key={n}>{n}</span>
          ))}
        </div>

        <div className="rtc-scroll">

          <div
            className="rtc-plot"
            key={version}
            style={{
              gridTemplateColumns:
                `repeat(${trials}, minmax(95px, 1fr))`
            }}
          >

            {Array.from(
              { length: trials },
              (_, i) => i + 1
            ).map(trial => (

              <div className="rtc-pair" key={trial}>

                {groups.map((group, index) => {

                  const record = group.outputs.find(
                    r => r.repeat === trial
                  );

                  const score = record?.score ?? null;
                  const height = Math.max(
                    0, Math.min(100, score ?? 0)
                  );

                  return (
                    <div
                      className={
                        `rtc-column ${
                          index === 0
                            ? "rtc-control"
                            : "rtc-experimental"
                        } ${visible ? "rtc-visible" : ""}`
                      }
                      key={group.id}
                      style={{
                        height: `${height}%`,
                        animationDelay:
                          `${(trial - 1) * 180 + index * 120}ms`
                      }}
                      title={
                        `${group.id}: ${score ?? "Failed"}`
                      }
                    >
                      <span className="rtc-value">
                        {score === null ? "N/A" : score.toFixed(1)}
                      </span>
                    </div>
                  );
                })}

                <span className="rtc-trial-label">
                  TRIAL {String(trial).padStart(2, "0")}
                </span>

              </div>
            ))}

          </div>
        </div>

      </div>

      <div className="rtc-legend">
        <span><i /> CONTROL</span>
        <span><i /> EXPERIMENTAL</span>
      </div>

    </section>
  );
}
