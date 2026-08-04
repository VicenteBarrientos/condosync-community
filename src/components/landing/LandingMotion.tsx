"use client";

import { useEffect } from "react";

const POINTER_PROPERTIES = [
  "--landing-pointer-x",
  "--landing-pointer-y",
  "--landing-tilt-x",
  "--landing-tilt-y",
  "--landing-parallax-x",
  "--landing-parallax-y",
] as const;

export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".landing-shell");
    if (!root) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let pointerFrame = 0;
    let scrollFrame = 0;

    const resetPointer = () => {
      POINTER_PROPERTIES.forEach((property) => root.style.removeProperty(property));
    };

    const updateScrollProgress = () => {
      scrollFrame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
      root.style.setProperty("--landing-scroll-progress", progress.toFixed(4));
    };

    const scheduleScrollProgress = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(updateScrollProgress);
    };

    const updatePointer = (event: PointerEvent) => {
      if (reducedMotion.matches || event.pointerType === "touch") return;

      window.cancelAnimationFrame(pointerFrame);
      pointerFrame = window.requestAnimationFrame(() => {
        const normalizedX = event.clientX / window.innerWidth - 0.5;
        const normalizedY = event.clientY / window.innerHeight - 0.5;

        root.style.setProperty("--landing-pointer-x", `${event.clientX}px`);
        root.style.setProperty("--landing-pointer-y", `${event.clientY}px`);
        root.style.setProperty("--landing-tilt-x", `${normalizedX * 2.6}deg`);
        root.style.setProperty("--landing-tilt-y", `${normalizedY * -1.8}deg`);
        root.style.setProperty("--landing-parallax-x", `${normalizedX * 18}px`);
        root.style.setProperty("--landing-parallax-y", `${normalizedY * 12}px`);
      });
    };

    const handleMotionPreference = () => {
      if (reducedMotion.matches) resetPointer();
    };

    updateScrollProgress();
    window.addEventListener("scroll", scheduleScrollProgress, { passive: true });
    window.addEventListener("resize", scheduleScrollProgress);
    window.addEventListener("pointermove", updatePointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", resetPointer);
    reducedMotion.addEventListener("change", handleMotionPreference);

    return () => {
      window.cancelAnimationFrame(pointerFrame);
      window.cancelAnimationFrame(scrollFrame);
      window.removeEventListener("scroll", scheduleScrollProgress);
      window.removeEventListener("resize", scheduleScrollProgress);
      window.removeEventListener("pointermove", updatePointer);
      document.documentElement.removeEventListener("pointerleave", resetPointer);
      reducedMotion.removeEventListener("change", handleMotionPreference);
      root.style.removeProperty("--landing-scroll-progress");
      resetPointer();
    };
  }, []);

  return null;
}
