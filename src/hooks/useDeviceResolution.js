import { useState, useEffect } from "react";

function getScreenMetrics() {
  const width =
    typeof window !== "undefined" ? window.innerWidth : 390;
  const height =
    typeof window !== "undefined" ? window.innerHeight : 844;
  const dpr =
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  const isPortrait = height >= width;
  const breakpoint =
    width < 360
      ? "xs" // very compact phones
      : width < 480
      ? "sm" // standard phones (e.g., Galaxy A51 / most Android phones)
      : width < 768
      ? "md" // large phones / foldables
      : "lg"; // tablets / landscape / emulator windows

  return {
    width,
    height,
    dpr,
    physicalWidth: Math.round(width * dpr),
    physicalHeight: Math.round(height * dpr),
    isPortrait,
    isCompact: height < 680 || width < 360,
    breakpoint,
  };
}

export function useDeviceResolution() {
  const [metrics, setMetrics] = useState(getScreenMetrics);

  useEffect(() => {
    const update = () => {
      const next = getScreenMetrics();
      setMetrics(next);

      const root = document.documentElement;
      root.style.setProperty("--app-vw", `${next.width}px`);
      root.style.setProperty("--app-vh", `${next.height}px`);
      root.style.setProperty("--app-dpr", String(next.dpr));
      root.dataset.screenBreakpoint = next.breakpoint;
      root.dataset.screenCompact = next.isCompact ? "1" : "0";
    };

    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);

    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return metrics;
}