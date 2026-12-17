'use client';
import { useCallback, useEffect, useState } from 'react';

/**
 * Load something from the backend when `key` changes, and again every `everyMs`.
 * `data` belongs to the current key only, so a chart never shows the previous device's values.
 */
export function useLoaded<T>(key: string, load: () => Promise<T> | T, everyMs = 30000) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key: '' });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    const run = () => Promise.resolve(load()).then(
      data => { if (live) setState({ key, data }); },
      (e: unknown) => { if (live) setState(s => ({ key, data: s.key === key ? s.data : undefined, error: e instanceof Error ? e.message : String(e) })); },
    );
    void run();
    const timer = window.setInterval(run, everyMs);
    return () => { live = false; window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, again, everyMs]);
  const reload = useCallback(() => setAgain(n => n + 1), []);
  return { data: state.key === key ? state.data : undefined, error: state.key === key ? state.error : undefined, reload };
}
