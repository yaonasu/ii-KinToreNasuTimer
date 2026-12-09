import {useCallback, useEffect, useRef, useState} from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export function useWakeLock(active: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const shouldRetryRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const activeRef = useRef<boolean>(active);
  const generationRef = useRef<number>(0);
  const [isLocked, setIsLocked] = useState(false);

  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as Navigator & {wakeLock?: {request: (t: 'screen') => Promise<WakeLockSentinelLike>}})
      .wakeLock?.request === 'function';

  const releaseSpecificSentinel = useCallback(async (target: WakeLockSentinelLike | null) => {
    if (!target) return;

    if (sentinelRef.current === target) {
      sentinelRef.current = null;
      if (mountedRef.current) {
        setIsLocked(false);
      }
    }

    if (!target.released) {
      try {
        await target.release();
      } catch {
        // Ignore release errors
      }
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (!mountedRef.current || !activeRef.current || document.hidden) return;
    if (!isSupported) {
      if (import.meta.env.DEV && import.meta.env.MODE === 'development') {
        console.warn('[WakeLock] Screen Wake Lock API is not supported in this browser.', {
          isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
        });
      }
      return;
    }
    if (sentinelRef.current && !sentinelRef.current.released) return;

    if (inFlightRef.current) {
      shouldRetryRef.current = true;
      return;
    }

    const requestGen = generationRef.current;
    shouldRetryRef.current = false;

    const run = (async () => {
      try {
        const wakeLockApi = (
          navigator as Navigator & {
            wakeLock: {request: (type: 'screen') => Promise<WakeLockSentinelLike>};
          }
        ).wakeLock;
        const sentinel = await wakeLockApi.request('screen');

        const stillNeeded =
          mountedRef.current &&
          activeRef.current &&
          !document.hidden &&
          generationRef.current === requestGen;

        if (!stillNeeded) {
          if (!sentinel.released) {
            try {
              await sentinel.release();
            } catch {
              // Ignore release errors
            }
          }
          return;
        }

        if (sentinelRef.current && sentinelRef.current !== sentinel) {
          void releaseSpecificSentinel(sentinelRef.current);
        }

        sentinelRef.current = sentinel;
        setIsLocked(true);

        sentinel.addEventListener?.('release', () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            if (mountedRef.current) {
              setIsLocked(false);
            }
          }
        });
      } catch (err) {
        if (import.meta.env.DEV && import.meta.env.MODE === 'development') {
          const name = err instanceof Error ? err.name : 'UnknownError';
          const message = err instanceof Error ? err.message : String(err);
          console.warn('[WakeLock] Failed to acquire screen wake lock:', {
            name,
            message,
            isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
            inIframe: typeof window !== 'undefined' ? window.self !== window.top : false,
          });
        }
        if (mountedRef.current && generationRef.current === requestGen && !sentinelRef.current) {
          setIsLocked(false);
        }
      } finally {
        inFlightRef.current = null;
        const shouldRetry = shouldRetryRef.current;
        shouldRetryRef.current = false;
        if (
          shouldRetry &&
          mountedRef.current &&
          activeRef.current &&
          !document.hidden &&
          (!sentinelRef.current || sentinelRef.current.released)
        ) {
          void acquireWakeLock();
        }
      }
    })();

    inFlightRef.current = run;
    await run;
  }, [isSupported, releaseSpecificSentinel]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeRef.current = false;
      generationRef.current += 1;
      void releaseSpecificSentinel(sentinelRef.current);
    };
  }, [releaseSpecificSentinel]);

  useEffect(() => {
    activeRef.current = active;
    generationRef.current += 1;
    if (active) {
      void acquireWakeLock();
    } else {
      void releaseSpecificSentinel(sentinelRef.current);
    }
  }, [active, acquireWakeLock, releaseSpecificSentinel]);

  useEffect(() => {
    if (!active) return;
    const handleVisibility = () => {
      if (!document.hidden) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [active, acquireWakeLock]);

  return {isSupported, isLocked};
}
