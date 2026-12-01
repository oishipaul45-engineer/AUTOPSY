import AccountPortal from "./components/AccountPortal";
import { exchangeGithubTicket, startGithubLogin } from "./services/accounts";
import ResearchAccess from "./components/ResearchAccess";

import WorkspaceNavigation from "./components/WorkspaceNavigation";










import InvestigationResults, { LiveProgress, HistoryArchive } from "./components/AdvancedResults";
import { prepareInvestigation, checkHealth } from "./services/autopsy";
import type { Investigation } from "./services/autopsy";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {
  ArrowUpRight, ArrowRight, Activity,
  ScanLine, FlaskConical, GitBranch,
  Fingerprint, Terminal, Crosshair,
  ChevronRight, RotateCcw
} from "lucide-react";
import "./App.css";
import ChromaticMotion from "./ChromaticMotion";

const AutonomousAgent = lazy(() => import("./components/AutonomousAgent"));
const OfflineConsole = lazy(() => import("./components/OfflineConsole"));
const ValidationLab = lazy(() => import("./components/ValidationLab"));
const InteractionLab = lazy(() => import("./components/InteractionLab"));
const BreakEvenLab = lazy(() => import("./components/BreakEvenLab"));
const RepairLab = lazy(() => import("./components/RepairLab"));
const BenchmarkLab = lazy(() => import("./components/BenchmarkLab"));
const EfficiencyObservatory = lazy(() => import("./components/EfficiencyObservatory"));
const ResearchLab = lazy(() => import("./components/ResearchLab"));
const ModelArena = lazy(() => import("./components/ModelArena"));
const PromptGenome = lazy(() => import("./components/PromptGenome"));
const PredictionPanel = lazy(() => import("./components/PredictionPanel"));

function WorkspaceLoading() {
  return (
    <div
      className="workspace-loading"
      role="status"
      aria-live="polite"
    >
      <div className="workspace-loading-signal" />
      <small>AUTOPSY / INITIALIZING MODULE</small>
      <strong>Preparing workspace.</strong>
      <p>Loading local application resources.</p>
    </div>
  );
}

function Waveform() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;

    const ctx = el.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let animation = 0;
    let mouseX = 0;
    let mouseY = 0;
    let waveformVisible = true;
    let lastFrame = 0;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const waveformObserver = new IntersectionObserver(
      entries => {
        waveformVisible = entries[0].isIntersecting;
      },
      { threshold: 0 }
    );

    waveformObserver.observe(el);

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      el.width = el.clientWidth * ratio;
      el.height = el.clientHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const move = (e: PointerEvent) => {
      mouseX = e.clientX / window.innerWidth - 0.5;
      mouseY = e.clientY / window.innerHeight - 0.5;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move);

    const draw = (now: number) => {

      animation = requestAnimationFrame(draw);

      if (!waveformVisible || document.hidden)
        return;

      if (reducedMotion.matches)
        return;

      if (now - lastFrame < 1000 / 30)
        return;

      lastFrame = now;
      const w = el.clientWidth;
      const h = el.clientHeight;

      ctx.clearRect(0, 0, w, h);
      frame += 0.024;

      for (let j = 0; j < 70; j++) {
        ctx.beginPath();

        for (let i = 0; i <= 220; i++) {
          const u = i / 220;
          const x = u * w;
          const envelope = Math.sin(u * Math.PI);

          const y =
            h * 0.5 +
            Math.sin(u * 12 + j * 0.085 + frame) *
              envelope * h * 0.19 +
            Math.cos(u * 5 - frame + j * 0.12) *
              h * 0.09 +
            (j - 35) * 2.2 +
            Math.sin(u * 9 + mouseX * 5) *
              mouseY * envelope * 95;

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        ctx.strokeStyle =
          j % 5 === 0
            ? "rgba(255,84,46,0.85)"
            : `rgba(240,219,203,${0.08 + j / 220})`;

        ctx.lineWidth = j % 5 === 0 ? 1.2 : 0.65;
        ctx.stroke();
      }

    };

    animation = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animation);
      waveformObserver.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return <canvas ref={canvas} className="wave-canvas" />;
}

const fragments = [
  {
    word: "simple",
    type: "AMBIGUITY",
    explanation: "Simplicity has no defined measurable criteria."
  },
  {
    word: "modern",
    type: "SUBJECTIVITY",
    explanation: "The desired visual language is unspecified."
  },
  {
    word: "very creative",
    type: "VAGUE INSTRUCTION",
    explanation: "Creativity is requested without concrete constraints."
  }
];

function App() {
  const [page, setPage] = useState<"home" | "lab" | "repair" | "efficiency" | "interaction" | "validation" | "offline" | "access" | "agent">("home");
  const [selected, setSelected] = useState(0);
  const [authError, setAuthError] = useState("");

  useEffect(() => {

    const onLoginSuccess = () => {
      setAuthError("");
      setPage("home");
      window.scrollTo({
        top: 0,
        behavior: "instant"
      });
    };

    window.addEventListener(
      "autopsy-login-success",
      onLoginSuccess
    );

    return () => window.removeEventListener(
      "autopsy-login-success",
      onLoginSuccess
    );

  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get("github_ticket");
    const error = params.get("github_error");
    const start = params.get("github_start") === "1";
    if (ticket || error || start) {
      window.history.replaceState({}, "", window.location.pathname);
      setPage("access");
      if (start) void startGithubLogin().catch(() => {
        setAuthError("Unable to start GitHub sign-in. Please check your connection and try again.");
      });
      if (ticket) void exchangeGithubTicket(ticket).catch((reason: unknown) => {
        setAuthError(reason instanceof Error ? reason.message : "GitHub sign-in failed. Please try again.");
      });
      if (error) setAuthError("GitHub sign-in was not completed. If an account already exists, sign in with its original method.");
    }
  }, []);

  const [sectionTarget, setSectionTarget] =
    useState<{id: string; stamp: number} | null>(null);

  function navigateToSection(id: string) {
    setPage("lab");
    setSectionTarget({id, stamp: Date.now()});
  }

  useEffect(() => {
    if (page !== "lab" || !sectionTarget) return;

    let timer = 0;
    let attempts = 0;

    const scrollToTarget = () => {

      const target = document.getElementById(
        sectionTarget.id
      );

      if (target) {
        target.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
        return;
      }

      attempts++;

      if (attempts < 100)
        timer = window.setTimeout(
          scrollToTarget, 100
        );
    };

    timer = window.setTimeout(scrollToTarget, 0);

    return () => window.clearTimeout(timer);
  }, [page, sectionTarget]);
  const [prompt, setPrompt] = useState("");
  const [repairPrompt, setRepairPrompt] = useState("");
  const [output, setOutput] = useState("");
  const [expected, setExpected] = useState("");
  const [model, setModel] = useState("gemini");
  const [runs, setRuns] = useState("1");
  const [message, setMessage] = useState("");
  const [investigation, setInvestigation] =
    useState<Investigation | null>(null);
  const [loading, setLoading] = useState(false);
  const [engineOnline, setEngineOnline] = useState(false);
  const activeAccount = useRef<string | null>(null);
  useEffect(() => {
    const onAccount = (event: Event) => {
      const next = (event as CustomEvent<{user: {id: string}} | null>).detail?.user.id || null;
      if (next !== activeAccount.current) {
        activeAccount.current = next;
        setInvestigation(null);
        setMessage("");
        setPrompt("");
        setOutput("");
        setExpected("");
        if (!next) setPage("access");
      }
    };
    window.addEventListener("autopsy-account", onAccount);
    return () => window.removeEventListener("autopsy-account", onAccount);
  }, []);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      const online = await checkHealth();
      if (active) setEngineOnline(online);
    };

    void refresh();

    const timer = window.setInterval(refresh, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);


  function navigate(target: "home" | "lab" | "repair" | "efficiency" | "interaction" | "validation" | "offline" | "access" | "agent") {
    setPage(target);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function runAutopsy() {
    if (!prompt.trim() || !expected.trim()) {
      setMessage(
        "Provide an original prompt and your expected result."
      );
      return;
    }

    const startedFor = activeAccount.current;
    setLoading(true);
    setMessage("");
    setInvestigation(null);

    try {
      const result = await prepareInvestigation({
        prompt,
        failed_output: output,
        expected_result: expected,
        model,
        repeats: Number(runs)
      });

      if (startedFor !== activeAccount.current) return;
      setInvestigation(result);
      setEngineOnline(true);
      setMessage("Live investigation completed successfully.");
    } catch (error) {
      if (startedFor !== activeAccount.current) return;
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <ChromaticMotion />

      
      <WorkspaceNavigation
        page={page}
        navigate={navigate}
        navigateToSection={navigateToSection}
        engineOnline={engineOnline}
      />


      <Suspense fallback={<WorkspaceLoading />}>
{page === "home" ? (
        <main>
          <section className="hero">
            <div className="hero-content">
              <div className="eyebrow">
                <span className="status-dot" />
                INDEPENDENT INSTITUTE OF LANGUAGE FORENSICS
              </div>

              <h1>
                Language<br />
                
                <span>has an anatomy.</span>
              </h1>

              <div className="hero-description">
                <span className="vertical-line" />
                <p>
                  Natural language is the newest programming
                  language. It's time it had a debugger.
                </p>
              </div>

              <button
                className="primary-button"
                onClick={() => navigate("lab")}
              >
                Initiate Autopsy <ArrowUpRight size={21} />
              </button>

              <a className="text-link" href="#methodology">
                Explore methodology <ArrowRight size={15} />
              </a>
            </div>

            <div className="hero-visual">
              <div className="visual-label">
                <span>ARCHIVE / SPECIMEN 001</span>
                <span>LIVE SPECIMEN</span>
              </div>

              <div className="specimen-stage">
  <div className="specimen-grid" />
  <div className="specimen-coordinate coord-one">
    23.041 / 88.369
  </div>
  <div className="specimen-coordinate coord-two">
    SUBJECT / L-001
  </div>

  <div className="orbital-system">
    {Array.from({ length: 12 }, (_, i) => (
      <div
        className="orbit"
        key={i}
        style={{
          transform:
            `rotate(${i * 15}deg) scale(${1 - i * .025})`
        }}
      />
    ))}

    <div className="specimen-letter">Aa</div>
    <div className="specimen-letter echo">Aa</div>
    <div className="specimen-axis axis-x" />
    <div className="specimen-axis axis-y" />
    <div className="specimen-core" />
  </div>

  <div className="annotation annotation-one">
    <span>01</span>
    SEMANTIC<br />AMBIGUITY
  </div>

  <div className="annotation annotation-two">
    <span>02</span>
    INSTRUCTION<br />CONFLICT
  </div>

  <div className="annotation annotation-three">
    <span>03</span>
    CONTEXTUAL<br />FRAGMENT
  </div>

  <div className="specimen-scan" />

  <div className="specimen-caption">
    FIG 01 — ANATOMY OF AN INSTRUCTION
  </div>

  <div className="signal-strip">
    <Waveform />
  </div>
</div>

              <div className="visual-cross cross-one">+</div>
              <div className="visual-cross cross-two">+</div>

              <div className="visual-footer">
                <span>SIMULATED SIGNAL / 001</span>
                <span>INTERACTIVE FIELD</span>
              </div>
            </div>

            <div className="hero-index">01 / 04</div>
          </section>

          <div className="ticker">
            <span>DISSECT</span><Activity />
            <span>ISOLATE</span><Activity />
            <span>INVESTIGATE</span><Activity />
            <span>RECONSTRUCT</span><Activity />
            <span>VERIFY</span><Activity />
          </div>

          <section className="section problem">
            <div className="section-index">
              01 / THE PROBLEM
            </div>

            <h2>
              Failure is not<br />
              <em>an accident.</em>
            </h2>

            <p>
              A failed prompt is more than a bad instruction.
              It's an experiment waiting to be understood.
              AUTOPSY is designed to isolate the variables,
              investigate their effects and reconstruct prompts
              with measurable evidence.
            </p>
          </section>

          <section className="section dissection">
            <div className="section-index">
              02 / THE DISSECTION
            </div>

            <div className="section-heading">
              <h2>The dissection<br />table.</h2>
              <ScanLine size={60} strokeWidth={0.8} />
            </div>

            <div className="dissection-grid">
              <div className="prompt-specimen">
                <div className="panel-label">
                  SPECIMEN 001
                  <span>ILLUSTRATIVE DEMO</span>
                </div>

                <p className="specimen-text">
                  Build a{" "}
                  <button onClick={() => setSelected(0)}
                    className={selected === 0 ? "fragment active" : "fragment"}>
                    simple
                  </button>{" "}
                  website with a{" "}
                  <button onClick={() => setSelected(1)}
                    className={selected === 1 ? "fragment active" : "fragment"}>
                    modern
                  </button>{" "}
                  interface that is{" "}
                  <button onClick={() => setSelected(2)}
                    className={selected === 2 ? "fragment active" : "fragment"}>
                    very creative
                  </button>.
                </p>

                <small>SELECT A HIGHLIGHTED FRAGMENT</small>
              </div>

              <div className="diagnosis">
                <Fingerprint size={34} strokeWidth={1} />
                <div className="panel-label">POTENTIAL DIAGNOSIS</div>
                <h3>{fragments[selected].word}</h3>
                <span className="diagnosis-tag">
                  {fragments[selected].type}
                </span>
                <p>{fragments[selected].explanation}</p>
                <small>
                  HYPOTHESIS ONLY — REQUIRES MODEL EXPERIMENTS
                </small>
              </div>
            </div>
          </section>

          <section className="section methodology" id="methodology">
            <div className="section-index">
              03 / THE METHODOLOGY
            </div>

            <h2>A method<br />for the madness.</h2>

            <div className="method-grid">
              {[
                {
                  icon: ScanLine,
                  title: "Dissect",
                  text: "Separate the original prompt into meaningful instructions."
                },
                {
                  icon: FlaskConical,
                  title: "Experiment",
                  text: "Remove or replace instructions in controlled variations."
                },
                {
                  icon: GitBranch,
                  title: "Evaluate",
                  text: "Compare repeated outputs against the intended goal."
                },
                {
                  icon: Fingerprint,
                  title: "Reconstruct",
                  text: "Build an improved prompt supported by experimental evidence."
                }
              ].map((item, i) => (
                <article className="method-card" key={item.title}>
                  <div className="method-top">
                    <span>0{i + 1}</span>
                    <item.icon size={34} strokeWidth={1} />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="section final-section">
            <div className="section-index">04 / ENTER THE LAB</div>
            <h2>Every failure<br />leaves a trace.</h2>
            <button
              className="primary-button"
              onClick={() => navigate("lab")}
            >
              Begin Investigation <ArrowUpRight />
            </button>
          </section>
        </main>
      ) : page === "access" ? (

        <main className="access-workspace">

          <div className="access-workspace-top">

            <small>WORKSPACE / 008</small>

            <button onClick={() => navigate("home")}>
              Back to Index
            </button>

          </div>

          <div className="access-workspace-hero">

            <small>SECURITY / AUTHENTICATION</small>

            <h1>
              Authorized<span>.</span><br />
              Access<span>.</span>
            </h1>

            <p>
              Secure access to live research engines,
              protected experiments and private
              investigation history.
            </p>

          </div>

          <AccountPortal authError={authError} />

          <details className="administrator-access">
            <summary>Administrator access</summary>
            <ResearchAccess />
          </details>

          <div className="access-privacy-note">

            <small>PRIVACY PROTOCOL</small>

            <p>
              Public offline diagnostics remain accessible
              without researcher authentication.
              Access keys are never permanently stored
              in the browser.
            </p>

          </div>

        </main>

      ) : page === "agent" ? (

        <AutonomousAgent />

      ) : page === "offline" ? (

        <OfflineConsole />

      ) : page === "validation" ? (

        <main className="validation-workspace">

          <div className="acre-workspace-top">

            <div className="lab-breadcrumb">
              Workspace <ChevronRight size={14} />
              Validation
            </div>

            <button
              className="validation-back"
              onClick={() => navigate("lab")}
            >
              Back to Laboratory
            </button>

          </div>

          <div className="validation-index">

            <span>WORKSPACE / 005</span>

            <span>
              {engineOnline
                ? "ENGINE ONLINE"
                : "ENGINE OFFLINE"}
            </span>

          </div>

          <div className="validation-hero">

            <div>

              <small>
                EMPIRICAL RESEARCH / AUTOPSY
              </small>

              <h1>
                Evidence over<br />
                assumptions<span>.</span>
              </h1>

              <p>
                Reproducible experiments.
                Measurable outcomes.
                Transparent limitations.
              </p>

            </div>

            <svg
              viewBox="0 0 320 300"
              className="validation-hero-visual"
              aria-hidden="true"
            >

              {Array.from({length: 36}, (_,i) => (

                <rect
                  key={i}
                  x={35 + (i % 6) * 43}
                  y={20 + Math.floor(i / 6) * 43}
                  width="34"
                  height="34"
                  rx="2"
                  fill="#cbf640"
                  opacity={.08 + ((i * 7) % 9) / 15}
                  className="validation-hero-cell"
                  style={{
                    animationDelay: `${i * .08}s`
                  }}
                />

              ))}

              <text
                x="160" y="295"
                textAnchor="middle"
                fill="#cbf640"
                fontSize="10"
              >
                ILLUSTRATIVE EVIDENCE MATRIX
              </text>

            </svg>

          </div>

          <ValidationLab />

        </main>

      ) : page === "interaction" ? (

        <main className="interaction-workspace">

          <div className="acre-workspace-top">

            <div className="lab-breadcrumb">
              Workspace <ChevronRight size={14} />
              Interaction Lab
            </div>

            <button
              className="interaction-back"
              onClick={() => navigate("lab")}
            >
              Back to Laboratory
            </button>

          </div>

          <div className="interaction-index">

            <span>WORKSPACE / 004</span>

            <span>
              {engineOnline
                ? "ENGINE ONLINE"
                : "ENGINE OFFLINE"}
            </span>

          </div>

          <div className="interaction-hero">

            <div>

              <small>
                INSTRUCTION DYNAMICS / AUTOPSY
              </small>

              <h1>
                Nothing exists<br />
                in isolation<span>.</span>
              </h1>

              <p>
                Investigate how individual instructions
                interact through controlled factorial
                experiments and measurable evidence.
              </p>

            </div>

            <svg
              viewBox="0 0 320 300"
              className="interaction-hero-graph"
              aria-hidden="true"
            >

              <circle
                cx="160" cy="150" r="110"
                fill="none"
                stroke="#e6a0ff20"
                strokeDasharray="4 5"
              />

              {[0,1,2,3,4,5].map(i => {

                const angle = i * Math.PI / 3;

                const x = 160 + Math.cos(angle) * 105;
                const y = 150 + Math.sin(angle) * 105;

                return (

                  <g key={i}>

                    <line
                      x1="160" y1="150"
                      x2={x} y2={y}
                      stroke="#e6a0ff60"
                      strokeDasharray="4 5"
                    />

                    <circle
                      cx={x} cy={y} r="17"
                      fill="#14111b"
                      stroke="#e6a0ff"
                      className="interaction-hero-node"
                      style={{
                        animationDelay: `${i * .35}s`
                      }}
                    />

                  </g>

                );

              })}

              <circle
                cx="160" cy="150" r="35"
                fill="#14111b"
                stroke="#e6a0ff"
                strokeWidth="2"
              />

              <text
                x="160" y="155"
                fill="#e6a0ff"
                textAnchor="middle"
                fontSize="13"
              >
                CORE
              </text>

              <text
                x="160" y="290"
                fill="#bcb1c9"
                textAnchor="middle"
                fontSize="10"
              >
                ILLUSTRATIVE INSTRUCTION NETWORK
              </text>

            </svg>

          </div>

          <p className="acre-privacy">
            Experiments send prompts and responses to
            Gemini. Do not include sensitive information.
          </p>

          <InteractionLab />

        </main>

      ) : page === "efficiency" ? (

        <main className="efficiency-workspace">

          <div className="acre-workspace-top">

            <div className="lab-breadcrumb">
              Workspace <ChevronRight size={14} />
              Efficiency
            </div>

            <button
              className="efficiency-back"
              onClick={() => navigate("lab")}
            >
              Back to Laboratory
            </button>

          </div>

          <div className="efficiency-index">
            WORKSPACE / 003
            <span>LOCAL ANALYSIS / ZERO API CALLS</span>
          </div>

          <div className="efficiency-hero">

            <div>

              <small>
                COMPUTATIONAL ECONOMICS / AUTOPSY
              </small>

              <h1>
                Intelligence<br />
                has a cost<span>.</span>
              </h1>

              <p>
                Optimization is only valuable when its
                benefits justify the resources it consumes.
                Measure the trade-offs with actual evidence.
              </p>

            </div>

            <div
              className="efficiency-signal"
              aria-hidden="true"
            >

              <svg viewBox="0 0 320 300">

                {[50,100,150,200,250].map(n => (
                  <g key={n}>
                    <line
                      x1="30" x2="290"
                      y1={n} y2={n}
                      stroke="#ffc24715"
                    />
                    <line
                      x1={n} x2={n}
                      y1="30" y2="265"
                      stroke="#ffc24715"
                    />
                  </g>
                ))}

                <path
                  d="M30 265 L290 35"
                  stroke="#bd9aff"
                  strokeWidth="2"
                  fill="none"
                  pathLength="1"
                  className="efficiency-signal-line"
                />

                <path
                  d="M30 180 L290 105"
                  stroke="#ffc247"
                  strokeWidth="2"
                  fill="none"
                  pathLength="1"
                  className="efficiency-signal-line"
                />

                <circle
                  cx="172.58"
                  cy="138.87"
                  r="6"
                  fill="#ffc247"
                  className="efficiency-signal-dot"
                />

                <text
                  x="160"
                  y="290"
                  textAnchor="middle"
                  fill="#ffc247"
                  fontSize="10"
                >
                  ILLUSTRATIVE RESOURCE CURVES
                </text>

              </svg>

            </div>

          </div>

          <BreakEvenLab />

        </main>

      ) : page === "repair" ? (

        <main className="acre-workspace">

          <div className="acre-workspace-top">

            <div className="lab-breadcrumb">
              Workspace <ChevronRight size={14} />
              Adaptive Repair
            </div>

            <button
              className="acre-back"
              onClick={() => navigate("lab")}
            >
              Back to Laboratory
            </button>

          </div>

          <div className="acre-workspace-index">

            <span>WORKSPACE / 002</span>

            <span>
              <span className="status-dot" />
              {engineOnline ? "ENGINE ONLINE" : "ENGINE OFFLINE"}
            </span>

          </div>

          <div className="acre-workspace-hero">

            <div>

              <small>ACRE / RESPONSE RECOVERY SYSTEM</small>

              <h1>
                Repair<span>.</span>
                <br />
                Revalidate<span>.</span>
              </h1>

              <p>
                A dedicated environment for targeted response
                correction and measurable constraint verification.
              </p>

            </div>

            <div className="acre-workspace-visual">

              <div className="acre-orbit orbit-a" />
              <div className="acre-orbit orbit-b" />
              <div className="acre-orbit orbit-c" />

              <Crosshair size={75} strokeWidth={0.6} />

              <span>ACRE / 001</span>

            </div>

          </div>

          <p className="acre-privacy">
            Repair requests and optional quality evaluations
            are processed by Gemini. Avoid sensitive information.
          </p>

          <RepairLab
            prompt={repairPrompt}
            onPromptChange={setRepairPrompt}
          />

        </main>

      ) : (
        <main className="laboratory">
          <aside className="lab-sidebar">
            <div className="panel-label">WORKSPACE / 001</div>
            <button className="sidebar-active">
              <Crosshair size={17} /> Investigation
            </button>
            <button onClick={() => document.querySelector(".advanced-graph")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              <GitBranch size={17} /> Experiment Tree
            </button>
            <button onClick={() => document.querySelector<HTMLButtonElement>(".advanced-archive-toggle")?.click()}>
              <Fingerprint size={17} /> Evidence
            </button>
            <button disabled={loading} onClick={() => {
              setPrompt("");
              setOutput("");
              setExpected("");
              setMessage(""); setInvestigation(null);
            }}>
              <RotateCcw size={17} /> Reset Case
            </button>

            <div className="sidebar-bottom">
              <span className="status-dot" />
              WORKSPACE READY
              <p>{engineOnline ? "BACKEND ONLINE" : "ENGINE OFFLINE"}</p>
            </div>
          </aside>

          <div className="lab-main">

            <div className="lab-breadcrumb">
              Laboratory <ChevronRight size={14} /> New Investigation
            </div>

            <div className="section-index">CASE FILE / NEW</div>
            <h1>Investigate<span>.</span></h1>

            <p className="lab-intro">
              Submit a failed prompt and define the result you expected.
            </p>

            <div id="lab-archive" className="lab-section-anchor">
<HistoryArchive busy={loading} revision={investigation?.case_id || ""} onOpen={(report) => {
              setInvestigation(report);
              setPrompt(report.original_prompt);
              setOutput(report.failed_output);
              setExpected(report.expected_result);
              setModel(report.model);
              setRuns(String(report.repeats));
              setMessage("Saved investigation loaded.");
            }} />
</div>
            <p className="live-muted">Prompts and outputs are sent to Gemini for processing and saved to the local evidence archive. Avoid sensitive information.</p>
            <div id="lab-prediction" className="lab-section-anchor">
<PredictionPanel prompt={prompt} onPromptChange={setPrompt} />
</div>
<div id="lab-genome" className="lab-section-anchor">
<PromptGenome prompt={prompt} onPromptChange={setPrompt} investigation={investigation} />
</div>
<div id="lab-arena" className="lab-section-anchor">
<ModelArena prompt={prompt} onPromptChange={setPrompt} />
</div>
<div id="lab-research" className="lab-section-anchor">
<ResearchLab prompt={prompt} onPromptChange={setPrompt} />
</div>
<div id="lab-efficiency" className="lab-section-anchor">
<EfficiencyObservatory />
</div>
<div id="lab-benchmark" className="lab-section-anchor">
<BenchmarkLab prompt={prompt} onPromptChange={setPrompt} />
</div>

<div id="lab-investigation" className="lab-grid lab-section-anchor">
              <div className="lab-inputs">
                <label>01 — ORIGINAL PROMPT</label>
                <textarea
                  value={prompt}
                  disabled={loading} onChange={e => setPrompt(e.target.value)}
                  placeholder="Paste the prompt that failed..."
                />

                <label>02 — FAILED OUTPUT</label>
                <textarea
                  value={output}
                  disabled={loading} onChange={e => setOutput(e.target.value)}
                  placeholder="Paste the model's previous response (optional)..."
                />

                <label>03 — EXPECTED RESULT</label>
                <textarea
                  value={expected}
                  disabled={loading} onChange={e => setExpected(e.target.value)}
                  placeholder="Describe what a successful response should achieve..."
                />

                <div className="settings">
                  <div>
                    <label>MODEL FAMILY</label>
                    <select value={model}
                      disabled={loading} onChange={e => setModel(e.target.value)}>
                      <option value="gemini">Gemini</option>
                      <option value="openai" disabled>OpenAI</option>
                      <option value="local" disabled>Local model</option>
                    </select>
                  </div>

                  <div>
                    <label>REPEATS PER EXPERIMENT</label>
                    <select value={runs}
                      disabled={loading} onChange={e => setRuns(e.target.value)}>
                      <option value="1">01 — Quick test</option>
                      <option value="3">03 — Standard</option>
                      <option value="5">05 — Extended</option>
                    </select>
                  </div>
                </div>

                <button className="primary-button" onClick={runAutopsy} disabled={loading}>
                  {loading ? "Investigating..." : "Run Autopsy"} <Activity size={20} />
                </button>

                {message && <div className="lab-message">{message}</div>}
              </div>

              <div className="evidence-panel">
                <div className="panel-label">
                  EVIDENCE TERMINAL
                  <Terminal size={18} />
                </div>

                {loading ? (
                  <LiveProgress />
                ) : investigation ? (
                  <InvestigationResults
                    key={investigation.case_id}
                    investigation={investigation}
                  />
                ) : (
                  <div className="empty-evidence">
                    <div className="radar">
                      <div className="radar-inner" />
                      <Crosshair size={45} strokeWidth={0.7} />
                    </div>

                    <h3>Awaiting investigation</h3>

                    <p>
                      Submit a prompt to begin a real
                      AI-powered investigation.
                    </p>

                    <span>
                      {engineOnline
                        ? "BACKEND ONLINE"
                        : "ENGINE OFFLINE"}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}

      </Suspense>

      <footer>
        <div className="brand">AUTOPSY<span>.</span></div>
        <span>DESIGNED FOR THE CURIOUS.</span>
        <span>LANGUAGE FORENSICS / 2026</span>
      </footer>
    </>
  );
}

export default App;










