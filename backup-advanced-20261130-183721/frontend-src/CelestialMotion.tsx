import { useEffect } from "react";
import "./Celestial.css";

export default function CelestialMotion() {
  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reduced) return;

    const root = document.documentElement;

    const onMove = (e: PointerEvent) => {
      root.style.setProperty(
        "--pointer-x",
        `${e.clientX / window.innerWidth * 100}%`
      );

      root.style.setProperty(
        "--pointer-y",
        `${e.clientY / window.innerHeight * 100}%`
      );

      const stage = document.querySelector<HTMLElement>(
        ".specimen-stage"
      );

      if (stage) {
        const rect = stage.getBoundingClientRect();

        const x = Math.max(-1, Math.min(
          1, (e.clientX - rect.left) / rect.width * 2 - 1
        ));

        const y = Math.max(-1, Math.min(
          1, (e.clientY - rect.top) / rect.height * 2 - 1
        ));

        stage.style.setProperty("--tilt-x", `${-y * 13}deg`);
        stage.style.setProperty("--tilt-y", `${x * 13}deg`);
      }
    };

    window.addEventListener("pointermove", onMove);

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("celestial-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });

    function observeSections() {
      document.querySelectorAll(".section").forEach(section => {
        if (!section.classList.contains("celestial-visible")) {
          section.classList.add("celestial-reveal");
          observer.observe(section);
        }
      });
    }

    observeSections();

    const mutations = new MutationObserver(observeSections);

    mutations.observe(document.getElementById("root")!, {
      childList: true,
      subtree: true
    });

    const magneticMove = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return;

      const button = e.target.closest<HTMLElement>(
        ".primary-button, .nav-launch"
      );

      if (!button) return;

      const rect = button.getBoundingClientRect();

      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;

      button.style.setProperty("--mag-x", `${x * .12}px`);
      button.style.setProperty("--mag-y", `${y * .18}px`);
    };

    const magneticReset = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return;

      const button = e.target.closest<HTMLElement>(
        ".primary-button, .nav-launch"
      );

      if (!button) return;

      if (
        e.relatedTarget instanceof Node &&
        button.contains(e.relatedTarget)
      ) return;

      button.style.setProperty("--mag-x", "0px");
      button.style.setProperty("--mag-y", "0px");
    };

    document.addEventListener("pointermove", magneticMove);
    document.addEventListener("pointerout", magneticReset);

    return () => {
      observer.disconnect();
      mutations.disconnect();

      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointermove", magneticMove);
      document.removeEventListener("pointerout", magneticReset);
    };
  }, []);

  return null;
}
