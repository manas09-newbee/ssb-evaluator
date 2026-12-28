import { useState, useEffect, useRef, useCallback } from "react";
import "./BrandIntro.css";

// Plays once per full page load; never replays on internal React Router navigation
let introCompletedThisLoad = false;

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function measurePositions(logoEl) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w0 = logoEl.offsetWidth || 260;
  const h0 = logoEl.offsetHeight || 64;

  // Optical center for movie title card
  const centerX = Math.round((vw - w0) / 2);
  const centerY = Math.round((vh - h0) / 2 - 14);

  const targetEl = document.querySelector('[data-brand-logo="true"]');
  if (!targetEl) {
    return {
      centerX,
      centerY,
      w0,
      h0,
      hasTarget: false,
      dockX: centerX,
      dockY: centerY - 24,
      dockScale: 0.94,
      letterSpacingPx: null,
    };
  }

  const targetRect = targetEl.getBoundingClientRect();
  const dockScale = w0 > 0 ? targetRect.width / w0 : 0.4;
  const dockX = targetRect.left;
  const dockY = targetRect.top + (targetRect.height - h0 * dockScale) / 2;

  return {
    centerX,
    centerY,
    w0,
    h0,
    hasTarget: true,
    dockX,
    dockY,
    dockScale,
  };
}

function BrandIntro() {
  const shouldPlay = !introCompletedThisLoad && !prefersReducedMotion();
  const [phase, setPhase] = useState(shouldPlay ? "enter" : "done");
  const [coords, setCoords] = useState(null);
  const logoRef = useRef(null);
  const timersRef = useRef([]);

  const finishIntro = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    introCompletedThisLoad = true;
    document.documentElement.setAttribute("data-intro-phase", "done");
    setPhase("done");
  }, []);

  // Synchronize HTML attribute with current animation phase for coordinated dashboard fade-in
  useEffect(() => {
    if (phase === "done") {
      document.documentElement.setAttribute("data-intro-phase", "done");
      return;
    }
    if (phase === "dock") {
      document.documentElement.setAttribute("data-intro-phase", "docking");
    } else {
      document.documentElement.setAttribute("data-intro-phase", "title");
    }
  }, [phase]);

  // Run choreography: enter -> hold (center stage title card) -> dock (smooth FLIP glide) -> done
  useEffect(() => {
    if (!shouldPlay) {
      document.documentElement.setAttribute("data-intro-phase", "done");
      return undefined;
    }

    let raf1 = 0;
    let raf2 = 0;

    raf1 = window.requestAnimationFrame(() => {
      const logoEl = logoRef.current;
      if (!logoEl) {
        finishIntro();
        return;
      }

      const initial = measurePositions(logoEl);
      setCoords(initial);

      // Reveal title card on the next paint frame
      raf2 = window.requestAnimationFrame(() => {
        setPhase("hold");
      });

      // After a cinematic title-card beat, re-measure exact header logo rect and launch smooth dock glide
      const dockTimer = window.setTimeout(() => {
        const el = logoRef.current;
        if (el) {
          setCoords(measurePositions(el));
        }
        setPhase("dock");
      }, 1750);

      // Hand off cleanly to permanent header logo right as glide settles
      const doneTimer = window.setTimeout(() => {
        finishIntro();
      }, 3150);

      timersRef.current.push(dockTimer, doneTimer);
    });

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        finishIntro();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [shouldPlay, finishIntro]);

  if (phase === "done") {
    return null;
  }

  const isHold = phase === "hold";
  const isDock = phase === "dock";

  let logoStyle = {
    opacity: 0,
    transform: "translate3d(-9999px, -9999px, 0)",
  };

  if (coords) {
    if (phase === "enter") {
      logoStyle = {
        opacity: 0,
        transform: `translate3d(${coords.centerX}px, ${coords.centerY + 14}px, 0) scale(0.95)`,
        transition: "none",
      };
    } else if (isHold) {
      logoStyle = {
        opacity: 1,
        transform: `translate3d(${coords.centerX}px, ${coords.centerY}px, 0) scale(1)`,
        transition:
          "transform 850ms cubic-bezier(0.22, 1, 0.36, 1), opacity 680ms ease-out",
      };
    } else if (isDock) {
      logoStyle = {
        opacity: coords.hasTarget ? 1 : 0,
        transform: `translate3d(${coords.dockX}px, ${coords.dockY}px, 0) scale(${coords.dockScale})`,
        transition: coords.hasTarget
          ? "transform 1350ms cubic-bezier(0.22, 1, 0.36, 1)"
          : "transform 720ms cubic-bezier(0.22, 1, 0.36, 1), opacity 640ms ease",
      };
    }
  }

  const topCaptionY = coords ? Math.max(24, coords.centerY - 30) : "42%";
  const bottomCaptionY = coords ? coords.centerY + coords.h0 + 14 : "56%";

  return (
    <div
      className={`olq-intro-overlay${isHold ? " is-hold" : ""}${isDock ? " is-docking" : ""}`}
      onClick={finishIntro}
      aria-hidden="true"
    >
      <div className="olq-intro-backdrop" />

      <div className="olq-intro-frame">
        <span className="olq-intro-corner tl" />
        <span className="olq-intro-corner tr" />
        <span className="olq-intro-corner bl" />
        <span className="olq-intro-corner br" />
      </div>

      <div
        className="olq-intro-caption-top"
        style={{ top: typeof topCaptionY === "number" ? `${topCaptionY}px` : topCaptionY }}
      >
        <span className="olq-intro-eyebrow">Services Selection Board</span>
      </div>

      <div ref={logoRef} className="olq-intro-logo" style={logoStyle}>
        OLQInsight
      </div>

      <div
        className="olq-intro-caption-bottom"
        style={{
          top: typeof bottomCaptionY === "number" ? `${bottomCaptionY}px` : bottomCaptionY,
        }}
      >
        <div className="olq-intro-rule" />
        <p className="olq-intro-tagline">Officer Like Qualities • Assessment Platform</p>
      </div>
    </div>
  );
}

export default BrandIntro;
