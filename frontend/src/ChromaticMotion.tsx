import { useEffect } from "react";
import "./Chromatic.css";

export default function ChromaticMotion() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let frame = 0;
    let pointerX = window.innerWidth / 2;
    let pointerY = window.innerHeight / 2;

    let currentX = pointerX;
    let currentY = pointerY;

    const chapterColors: Record<string, string> = {
      hero: "#ccff00",
      problem: "#10110e",
      dissection: "#ff5100",
      methodology: "#00ffcc",
      "final-section": "#dcff00",
      laboratory: "#ccff00"
    };

    const progress = document.createElement("div");
    progress.className = "chromatic-progress";
    progress.setAttribute("aria-hidden", "true");
    document.body.appendChild(progress);

    function updateScroll() {
      const height =
        document.documentElement.scrollHeight -
        window.innerHeight;

      const percent = height > 0
        ? window.scrollY / height
        : 0;

      progress.style.transform =
        `scaleX(${Math.min(1, Math.max(0, percent))})`;

      const center = window.innerHeight * .45;

      document.querySelectorAll<HTMLElement>(
        ".hero, .problem, .dissection, .methodology, .final-section, .laboratory"
      ).forEach(section => {
        const rect = section.getBoundingClientRect();

        if (rect.top <= center && rect.bottom > center) {
          const name = Object.keys(chapterColors).find(
            key => section.classList.contains(key)
          );

          if (name) {
            root.style.setProperty(
              "--current-accent",
              chapterColors[name]
            );
          }
        }
      });
    }

    function pointerMove(e: PointerEvent) {
      pointerX = e.clientX;
      pointerY = e.clientY;

      const stage = document.querySelector<HTMLElement>(
        ".specimen-stage"
      );

      if (stage) {
        const rect = stage.getBoundingClientRect();

        const x = Math.max(-1, Math.min(
          1,
          ((e.clientX - rect.left) / rect.width) * 2 - 1
        ));

        const y = Math.max(-1, Math.min(
          1,
          ((e.clientY - rect.top) / rect.height) * 2 - 1
        ));

        stage.style.setProperty(
          "--tilt-x", `${-y * 18}deg`
        );

        stage.style.setProperty(
          "--tilt-y", `${x * 18}deg`
        );
      }
    }

    function animatePointer() {
      currentX += (pointerX - currentX) * .09;
      currentY += (pointerY - currentY) * .09;

      root.style.setProperty(
        "--smooth-x", `${currentX}px`
      );

      root.style.setProperty(
        "--smooth-y", `${currentY}px`
      );

      root.style.setProperty(
        "--light-x",
        `${currentX / window.innerWidth * 100}%`
      );

      root.style.setProperty(
        "--light-y",
        `${currentY / window.innerHeight * 100}%`
      );

      frame = requestAnimationFrame(animatePointer);
    }

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("chapter-visible");
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: .08
    });

    function observeSections() {
      document.querySelectorAll<HTMLElement>(
        ".section"
      ).forEach(section => {
        if (!section.classList.contains("chapter-visible")) {
          section.classList.add("chapter-reveal");
          observer.observe(section);
        }
      });
    }

    const mutation = new MutationObserver(() => {
      observeSections();
      updateScroll();
    });

    if (!reduced) {
      observeSections();

      const appRoot = document.getElementById("root");

      if (appRoot) {
        mutation.observe(appRoot, {
          childList: true,
          subtree: true
        });
      }

      window.addEventListener(
        "pointermove", pointerMove
      );

      animatePointer();
    }

    window.addEventListener(
      "scroll", updateScroll, { passive: true }
    );

    window.addEventListener(
      "resize", updateScroll
    );

    updateScroll();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mutation.disconnect();
      progress.remove();

      window.removeEventListener(
        "pointermove", pointerMove
      );

      window.removeEventListener(
        "scroll", updateScroll
      );

      window.removeEventListener(
        "resize", updateScroll
      );
    };
  }, []);

  return null;
}
