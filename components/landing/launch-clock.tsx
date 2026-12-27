"use client";

import { useEffect, useState } from "react";
import { clockParts, launchAt } from "@/lib/public-launch";
import styles from "./launch.module.css";

const labels = ["Days", "Hours", "Minutes", "Seconds"];

export function LaunchClock({ now }: { now: number }) {
  const [left, setLeft] = useState(launchAt - now);
  useEffect(() => {
    // Count from server time, independent of the visitor's local timezone or clock offset.
    const start = Date.now();
    let reloading = false;
    const tick = () => {
      const ms = launchAt - now - Math.max(0, Date.now() - start);
      if (ms <= 0 && !reloading) {
        reloading = true;
        window.location.reload();
      }
      setLeft(Math.max(0, ms));
    };
    const interval = window.setInterval(tick, 1000);
    window.addEventListener("pageshow", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      window.removeEventListener("pageshow", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [now]);

  return (
    <div
      className={styles.clock}
      role="timer"
      aria-live="off"
      aria-label="Time until launch"
    >
      {clockParts(left).map((part, n) => (
        <div key={labels[n]} className={styles.unit}>
          <strong>{part}</strong>
          <span>{labels[n]}</span>
        </div>
      ))}
    </div>
  );
}
