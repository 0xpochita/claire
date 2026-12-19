"use client";

import { useEffect, useState } from "react";

export function useCountdown(seconds: number, active: boolean) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = window.setInterval(() => {
      setRemaining((value) => (value <= 1 ? seconds : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, seconds]);

  return active ? remaining : seconds;
}
