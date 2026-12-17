'use client';
import { useEffect, useState } from 'react';

/** How long to wait for the equipment (the PLC needs up to 10 s to detect a pump trip) before giving the toggle back to the operator. */
export const FEEDBACK_TIMEOUT_MS = 15000;

/**
 * Command / confirmed state for one piece of equipment.
 * `confirmed` and `commanded` come from the PLC via the backend; `send` posts the command. "Starting…" lasts until the PLC
 * confirms, but at most FEEDBACK_TIMEOUT_MS: after that `pending` is false again, so the toggle is never locked, and
 * `noFeedback` is true while the request and the confirmed state still disagree.
 * `commanded` null = the data source does not know the request, so nothing is ever pending.
 */
export function useEquipmentFeedback(confirmed: boolean, commanded: boolean | null, send: (target: boolean) => void) {
  const mismatch = commanded !== null && confirmed !== commanded;
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    setTimedOut(false);
    if (!mismatch) return;
    const t = window.setTimeout(() => setTimedOut(true), FEEDBACK_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [mismatch, commanded]);
  return { confirmed, commanded, pending: mismatch && !timedOut, noFeedback: mismatch && timedOut, send };
}
