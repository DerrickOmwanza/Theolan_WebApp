import { useEffect, useMemo, useRef, useState } from "react";

// Animates a stat like "8+", "500+", "98%" or "24/7" from zero to its final
// value each time the component mounts (so it replays on every page visit and
// on a hard refresh). The non-numeric parts are preserved verbatim:
//   "500+" -> counts 0…500, renders "500+"
//   "24/7" -> counts 0…24,  renders "24/7"
// A value with no leading number (nothing to count) renders unchanged.

const DURATION_MS = 1400;

// Fast out of the gate, easing into the final number.
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function parseStat(value) {
  const match = String(value).match(/^(\D*)(\d[\d,]*)(.*)$/);
  if (!match) {
    return { prefix: "", target: null, suffix: String(value) };
  }
  return {
    prefix: match[1],
    target: parseInt(match[2].replace(/,/g, ""), 10),
    suffix: match[3],
  };
}

export default function CountUpStat({ value, className }) {
  const { prefix, target, suffix } = useMemo(() => parseStat(value), [value]);
  const [count, setCount] = useState(target ?? 0);
  const frameRef = useRef(0);

  useEffect(() => {
    if (target === null) return;

    // Respect the OS "reduce motion" setting — jump straight to the value.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setCount(target);
      return;
    }

    setCount(0);
    let startTime = 0;
    const tick = (now) => {
      if (!startTime) startTime = now;
      const progress = Math.min((now - startTime) / DURATION_MS, 1);
      setCount(Math.round(easeOutCubic(progress) * target));
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(tick);
      }
    };
    frameRef.current = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frameRef.current);
  }, [target]);

  if (target === null) {
    return <span className={className}>{suffix}</span>;
  }

  return (
    <span className={className}>
      {prefix}
      {count.toLocaleString()}
      {suffix}
    </span>
  );
}
