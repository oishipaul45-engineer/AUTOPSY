import { useEffect, useState } from "react";
import { ShieldCheck, LockKeyhole } from "lucide-react";

import {
  getAccessStatus,
  unlockResearchAccess,
  clearResearchAccess
} from "../services/researchAccess";

import type {
  AccessStatus
} from "../services/researchAccess";

import "./ResearchAccess.css";

export default function ResearchAccess() {

  const [status, setStatus] =
    useState<AccessStatus | null>(null);

  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {

    let mounted = true;

    getAccessStatus()
      .then(result => {
        if (mounted) setStatus(result);
      })
      .catch(() => {
        if (mounted)
          setError("Access service unavailable.");
      });

    return () => { mounted = false; };

  }, []);

  async function unlock() {

    if (!key.trim() || busy) return;

    setBusy(true);
    setError("");

    try {

      const result =
        await unlockResearchAccess(key);

      setStatus(result);
      setKey("");

      window.dispatchEvent(
        new Event("autopsy:access-changed")
      );

    } catch (error) {

      setError(
        error instanceof Error
          ? error.message
          : "Unable to unlock access."
      );

    } finally {

      setBusy(false);

    }
  }

  function lock() {

    clearResearchAccess();

    setStatus(previous =>
      previous ? {
        ...previous,
        authorized: !previous.access_required,
        mode: previous.access_required
          ? "public"
          : "researcher"
      } : null
    );

    window.dispatchEvent(
      new Event("autopsy:access-changed")
    );
  }

  return (

    <section className="research-access">

      <div className="research-access-header">

        {status?.authorized
          ? <ShieldCheck size={20} />
          : <LockKeyhole size={20} />}

        <small>AUTOPSY / ACCESS CONTROL</small>

        <span>
          {status
            ? status.mode.toUpperCase() + " MODE"
            : "CHECKING ACCESS"}
        </span>

      </div>

      <h2>Researcher access.</h2>

      {!status?.access_required && status ? (

        <p>
          Local development mode.
          Research access is enabled.
        </p>

      ) : status?.authorized ? (

        <>

          <p>
            Protected research engines are unlocked.
          </p>

          <button onClick={lock}>
            LOCK RESEARCH ACCESS
          </button>

        </>

      ) : status ? (

        <form onSubmit={event => {
          event.preventDefault();
          void unlock();
        }}>

          <p>
            Enter your private key to access cloud
            experiments and server investigation history.
          </p>

          <input
            type="password"
            autoComplete="off"
            value={key}
            aria-label="Researcher access key"
            placeholder="Private researcher access key"
            onChange={event =>
              setKey(event.target.value)
            }
          />

          <button
            type="submit"
            disabled={busy || !key.trim()}
          >
            {busy
              ? "VERIFYING..."
              : "UNLOCK RESEARCH ACCESS"}
          </button>

        </form>

      ) : null}

      {error && (
        <p role="alert" className="research-access-error">
          {error}
        </p>
      )}

      <small>
        Access keys are not permanently stored
        in your browser.
      </small>

    </section>

  );
}
