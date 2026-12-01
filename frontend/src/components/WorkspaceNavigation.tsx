import { accountToken, getAccount, logoutAccount } from "../services/accounts";
import type { AccountProfile } from "../services/accounts";
import { LockKeyhole } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Menu, X, House, FlaskConical,
  ShieldCheck, Activity, GitBranch,
  ScanLine, ArrowUpRight, ChevronRight, WifiOff, Bot
} from "lucide-react";
import "./WorkspaceNavigation.css";

type Page =
  | "home"
  | "lab"
  | "repair"
  | "efficiency"
  | "interaction"
  | "validation"
  | "offline" | "access" | "agent";

interface Props {
  page: Page;
  navigate: (page: Page) => void;
  navigateToSection: (id: string) => void;
  engineOnline: boolean;
}

const laboratorySections = [
  {
    label: "Investigation",
    description: "Dissect and diagnose prompt failures.",
    id: "lab-investigation",
    color: "#f5f5f0"
  },
  {
    label: "AFPM Failure Prediction",
    description: "Predict risks before AI execution.",
    id: "lab-prediction",
    color: "#bd9aff"
  },
  {
    label: "Uncertainty Analysis",
    description: "Assess the reliability of predictions.",
    id: "lab-prediction",
    color: "#bd9aff"
  },
  {
    label: "Prompt Genome",
    description: "Map instructions and relationships.",
    id: "lab-genome",
    color: "#00ffcc"
  },
  {
    label: "Model Arena",
    description: "Compare responses across AI models.",
    id: "lab-arena",
    color: "#00ffcc"
  },
  {
    label: "Research Lab",
    description: "Run controlled prompt experiments.",
    id: "lab-research",
    color: "#ffc247"
  },
  {
    label: "Evaluator Agreement",
    description: "Compare independent AI evaluations.",
    id: "lab-research",
    color: "#ffc247"
  },
  {
    label: "Efficiency Analytics",
    description: "Measure token usage and latency.",
    id: "lab-efficiency",
    color: "#ffc247"
  },
  {
    label: "Benchmark Laboratory",
    description: "Compare prompt optimization strategies.",
    id: "lab-benchmark",
    color: "#cbf640"
  },
  {
    label: "Evidence Archive",
    description: "Revisit previous investigations.",
    id: "lab-archive",
    color: "#a3a99c"
  }
];

const items = [
  {
    id: "home",
    number: "01",
    label: "Index",
    description: "Return to the beginning",
    icon: House,
    color: "#f5f5f0"
  },
  {
    id: "lab",
    number: "02",
    label: "Laboratory",
    description: "Investigate prompt failures",
    icon: FlaskConical,
    color: "#f5f5f0"
  },
  {
    id: "repair",
    number: "03",
    label: "Adaptive Repair",
    description: "Correct and revalidate",
    icon: ShieldCheck,
    color: "#00ffcc"
  },
  {
    id: "efficiency",
    number: "04",
    label: "Efficiency",
    description: "Computational economics",
    icon: Activity,
    color: "#ffc247"
  },
  {
    id: "interaction",
    number: "05",
    label: "Interaction Lab",
    description: "Instruction relationships",
    icon: GitBranch,
    color: "#e6a0ff"
  },
  {
    id: "validation",
    number: "06",
    label: "Validation",
    description: "Experimental evidence",
    icon: ScanLine,
    color: "#cbf640"
  }
,
  {
    id: "offline",
    number: "07",
    label: "Offline Console",
    description: "Local diagnostic execution",
    icon: WifiOff,
    color: "#cbf640"
  }
,
  {
    id: "access",
    number: "08",
    label: "Researcher Access",
    description: "Secure research authentication",
    icon: LockKeyhole,
    color: "#cbf640"
  }
,
  {
    id: "agent",
    number: "09",
    label: "Autonomous Agent",
    description: "Investigate evidence, locally first",
    icon: Bot,
    color: "#cbf640"
  }
] as const;

export default function WorkspaceNavigation({
  page,
  navigate,
  navigateToSection,
  engineOnline
}: Props) {

  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  useEffect(() => {
    const update = (event: Event) => setProfile((event as CustomEvent<AccountProfile | null>).detail);
    window.addEventListener("autopsy-account", update);
    if (accountToken()) void getAccount().then(setProfile).catch(() => setProfile(null));
    return () => window.removeEventListener("autopsy-account", update);
  }, []);
  const [labExpanded, setLabExpanded] = useState(true);
  const trigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);

  useEffect(() => {

    if (!open) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    drawer.current?.querySelector("button")?.focus();

    function onKey(e: KeyboardEvent) {

      if (e.key === "Escape") {
        setOpen(false);
      }

      if (e.key === "Tab") {

        const elements =
          drawer.current?.querySelectorAll<HTMLElement>(
            "button:not([disabled]), a[href]"
          );

        if (!elements?.length) return;

        const first = elements[0];
        const last = elements[elements.length - 1];

        if (e.shiftKey &&
            document.activeElement === first) {

          e.preventDefault();
          last.focus();

        } else if (
          !e.shiftKey &&
          document.activeElement === last
        ) {

          e.preventDefault();
          first.focus();

        }

      }

    }

    window.addEventListener("keydown", onKey);

    return () => {

      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      trigger.current?.focus();

    };

  }, [open]);

  function selectPage(target: Page) {

    setOpen(false);
    navigate(target);

  }

  return (

    <>

      <header className="workspace-navbar">

        <button
          ref={trigger}
          className="workspace-brand"
          aria-label="Open AUTOPSY navigation"
          aria-expanded={open}
          aria-controls="workspace-drawer"
          onClick={() => setOpen(true)}
        >

          <div className="workspace-logo">

            <img
              src={`${import.meta.env.BASE_URL}autopsy-logo.png`}
              alt=""
            />

          </div>

          <span className="workspace-wordmark">
            autopsy<span>.</span>
          </span>

          <Menu
            size={18}
            strokeWidth={1.5}
            className="workspace-menu-icon"
          />

        </button>

        <div className="workspace-navbar-center">

          <i />

          LANGUAGE FORENSICS / V.01

        </div>

        <div className="landing-auth-actions">
          {profile ? (
            <div className="account-nav-menu">
              <button className="landing-signup" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}>{profile.user.name} ?</button>
              {profileOpen && <div className="account-nav-dropdown">
                <button onClick={() => { setProfileOpen(false); selectPage("access"); }}>Account dashboard</button>
                <button onClick={() => { setProfileOpen(false); void logoutAccount().catch(() => window.alert("Signed out locally, but server logout could not be confirmed.")); }}>Sign out</button>
              </div>}
            </div>
          ) : <>

          <button
            className="landing-signin"
            onClick={() => {
              sessionStorage.setItem("autopsy-auth-mode", "login");
              selectPage("access");
            }}
          >
            Sign in
          </button>

          <button
            className="landing-signup"
            onClick={() => {
              sessionStorage.setItem("autopsy-auth-mode", "signup");
              selectPage("access");
            }}
          >
            Sign up
          </button>

          </>}
        </div>

        <button
          className="workspace-launch"
          onClick={() => selectPage("lab")}
        >

          LAUNCH AUTOPSY

          <ArrowUpRight size={16} />

        </button>

      </header>

      <div
        className={`workspace-overlay ${open ? "visible" : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      <div
        ref={drawer}
        id="workspace-drawer"
        className={`workspace-drawer ${open ? "visible" : ""}`}
        role="dialog"
        aria-modal={open ? true : undefined}
        aria-label="AUTOPSY workspaces"
        aria-hidden={!open}
        inert={!open}
      >

        <div className="workspace-drawer-header">

          <div className="workspace-logo large">

            <img
              src={`${import.meta.env.BASE_URL}autopsy-logo.png`}
              alt="AUTOPSY emblem"
            />

          </div>

          <div>

            <div className="workspace-wordmark">
              autopsy<span>.</span>
            </div>

            <small>LANGUAGE FORENSICS</small>

          </div>

          <button
            className="workspace-close"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X size={23} strokeWidth={1.5} />
          </button>

        </div>

        

        <div className="workspace-section-label">
          RESEARCH DIRECTORY
        </div>

        <div className="workspace-links">

          {items.map((item, index) => (

            <div className="workspace-nav-group" key={item.id}>

            <button
              className={
                `workspace-link ${page === item.id ? "active" : ""}`
              }
              aria-current={
                page === item.id ? "page" : undefined
              }
              style={{
                color: item.color,
                transitionDelay: open
                  ? `${index * 35}ms`
                  : "0ms"
              }}
              aria-expanded={
                item.id === "lab" ? labExpanded : undefined
              }
              onClick={() => {
                if (item.id === "lab") {
                  setLabExpanded(value => !value);
                } else {
                  selectPage(item.id);
                }
              }}
            >

              <div className="workspace-link-icon">
                <item.icon size={20} strokeWidth={1.5} />
              </div>

              <div className="workspace-link-text">

                <strong>{item.label}</strong>

                <small>{item.description}</small>

              </div>

              <span className="workspace-link-number">
                {item.number}
              </span>

              <ChevronRight
                size={13}
                style={{
                  transform:
                    item.id === "lab" && labExpanded
                      ? "rotate(90deg)" : "none"
                }}
              />

            </button>

            {item.id === "lab" && labExpanded && (

              <div className="workspace-submenu">

                {laboratorySections.map(section => (

                  <button
                    key={section.label}
                    className="workspace-sub-link"
                    style={{color: section.color}}
                    onClick={() => {
                      setOpen(false);
                      navigateToSection(section.id);
                    }}
                  >
                    <span className="workspace-sub-dot" />
                    <span className="workspace-sub-content">
        <span className="workspace-sub-title">
          {section.label}
        </span>
        <span className="workspace-sub-description">
          {section.description}
        </span>
      </span>
                    <ChevronRight size={11} />
                  </button>

                ))}

              </div>

            )}

            </div>

          ))}

        </div>

        <div className="workspace-drawer-footer">

          <div className="workspace-engine-status">

            <i style={{
              background: engineOnline
                ? "#cbf640" : "#ff9166"
            }} />

            {engineOnline
              ? "BACKEND ONLINE"
              : "BACKEND OFFLINE"}

          </div>

          <p>Every failure leaves a trace.</p>

          <small>AUTOPSY / RESEARCH SYSTEM 2026</small>

        </div>

      </div>

    </>

  );
}
