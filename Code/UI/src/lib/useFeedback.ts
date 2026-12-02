'use client';
// TEST SIMULATION of command -> confirmed feedback. Replace with the real API + WebSocket feedback:
// `send` should POST the command and `confirmed` should come from equipment feedback, never from the click.
import { useEffect, useRef, useState } from 'react';

/** Simulated time for equipment to confirm a command. */
export const FEEDBACK_MS = 1800;

export function useSimulatedFeedback(initial: boolean) {
  const [confirmed, setConfirmed] = useState(initial);
  const [commanded, setCommanded] = useState(initial);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const send = (target: boolean) => {
    setCommanded(target);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setConfirmed(target), FEEDBACK_MS);
  };
  /** Force both to `value` at once (e.g. a trip stops the equipment): cancels any command in flight. */
  const reset = (value: boolean) => { window.clearTimeout(timer.current); setCommanded(value); setConfirmed(value); };
  return { confirmed, commanded, pending: confirmed !== commanded, send, reset };
}
