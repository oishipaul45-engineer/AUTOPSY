import { useEffect, useRef, useState } from "react";
import "./AnimatedCharts.css";

interface Datum {
  label: string;
  value: number | null;
  color?: string;
}

interface Props {
  title: string;
  data: Datum[];
  max?: number;
  unit?: string;
  color?: string;
  vertical?: boolean;
}

export default function AnimatedChart({
  title,
  data,
  max,
  unit = "",
  color = "#ccff00",
  vertical = false
}: Props) {

  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [version, setVersion] = useState(0);

  const limit = Math.max(
    1,
    max ?? Math.max(...data.map(d => d.value ?? 0))
  );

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

  const format = (value: number | null) =>
    value === null
      ? "N/A"
      : `${Number(value.toFixed(2))}${unit}`;

  return (
    <div
      ref={ref}
      className="av-chart"
      style={{ borderColor: `${color}40` }}
    >

      <div className="av-heading">
        <div>
          <small style={{ color }}>VISUAL EVIDENCE</small>
          <h4>{title}</h4>
        </div>

        <button
          type="button"
          className="av-replay"
          onClick={() => {
            setVisible(true);
            setVersion(v => v + 1);
          }}
        >
          REPLAY
        </button>
      </div>

      <div
        key={version}
        className={
          `av-body ${vertical ? "av-vertical" : "av-horizontal"}`
        }
      >

        {data.map((item, index) => {

          const percentage = Math.min(
            100,
            Math.max(0, ((item.value ?? 0) / limit) * 100)
          );

          const shade = item.color || color;

          return (
            <div
              className="av-item"
              key={`${item.label}-${index}`}
              title={`${item.label}: ${format(item.value)}`}
            >

              <div className="av-item-label">
                <span>{item.label}</span>
                <strong style={{ color: shade }}>
                  {format(item.value)}
                </strong>
              </div>

              <div className="av-track">

                <div
                  className={
                    `av-fill ${visible ? "av-animate" : ""}`
                  }
                  style={{
                    width: vertical
                      ? "100%" : `${percentage}%`,
                    height: vertical
                      ? `${percentage}%` : "100%",
                    background: `linear-gradient(
                      ${vertical ? "0deg" : "90deg"},
                      ${shade}70,
                      ${shade}
                    )`,
                    animationDelay: `${index * 90}ms`,
                    boxShadow: `0 0 16px ${shade}25`
                  }}
                />

              </div>

            </div>
          );
        })}

      </div>

      <div className="av-axis">
        {[0, 25, 50, 75, 100].map(n => (
          <span key={n}>
            {Number((limit * n / 100).toFixed(2))}
            {unit}
          </span>
        ))}
      </div>

    </div>
  );
}
