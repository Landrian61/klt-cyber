"use client";

import { useEffect, useState } from "react";

/**
 * The time, rounded to the minute and moved on every 30 seconds. A gate's
 * "can still change" and "can mark" flip on the minute, and the query args
 * stay put in between.
 */
export function useMinuteClock(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 60_000) * 60_000), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
