import {useCallback, useEffect, useRef, useState} from 'react';
import {
  playVibeTone,
  SET_COMPLETE_TONE_DURATION_MS,
  SET_COMPLETE_VIBE_DURATION_MS,
  triggerVibrate,
  unlockAudioContext,
  VIBE_DURATION_MS,
} from '../utils/feedback';

export type TimerStatus = 'idle' | 'running' | 'paused';

export const SET_DURATION_MS = 60_000;
// Elapsed seconds corresponding to remaining 47, 46, 45, 15, 5, 4, 3, 2, 1 seconds
const MILESTONE_ELAPSED_SECONDS = [13, 14, 15, 45, 55, 56, 57, 58, 59] as const;

interface UseKintoreTimerOptions {
  soundEnabled: boolean;
  onSetComplete?: () => void;
}

export function useKintoreTimer({
  soundEnabled,
  onSetComplete,
}: UseKintoreTimerOptions) {
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [remainingMs, setRemainingMs] = useState<number>(SET_DURATION_MS);
  const [vibePulseKey, setVibePulseKey] = useState<number>(0);

  const statusRef = useRef<TimerStatus>('idle');
  const remainingMsRef = useRef<number>(SET_DURATION_MS);
  const lastFrameTimeRef = useRef<number>(0);
  const firedMilestonesRef = useRef<Set<number>>(new Set());
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const onSetCompleteRef = useRef<(() => void) | undefined>(onSetComplete);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onSetCompleteRef.current = onSetComplete;
  }, [onSetComplete]);

  const fireFeedback = useCallback((isSetEnd: boolean) => {
    const vibeDurationMs = isSetEnd ? SET_COMPLETE_VIBE_DURATION_MS : VIBE_DURATION_MS;
    const toneDurationMs = isSetEnd ? SET_COMPLETE_TONE_DURATION_MS : VIBE_DURATION_MS;
    triggerVibrate(vibeDurationMs, 'timer');
    if (soundEnabledRef.current) {
      playVibeTone(toneDurationMs, isSetEnd);
    }
    setVibePulseKey((prev) => prev + 1);
  }, []);

  const pauseFromOverlay = useCallback(() => {
    if (statusRef.current !== 'running') return;
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);

  const toggleStartPauseResume = useCallback(() => {
    unlockAudioContext();

    if (statusRef.current === 'running') {
      statusRef.current = 'paused';
      setStatus('paused');
      return;
    }

    lastFrameTimeRef.current = performance.now();
    statusRef.current = 'running';
    setStatus('running');
  }, []);

  const reset = useCallback(() => {
    statusRef.current = 'idle';
    remainingMsRef.current = SET_DURATION_MS;
    firedMilestonesRef.current.clear();
    setStatus('idle');
    setRemainingMs(SET_DURATION_MS);
  }, []);

  useEffect(() => {
    if (status !== 'running') return;

    let rafId = 0;
    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (statusRef.current !== 'running') return;

      const delta = Math.max(0, now - lastFrameTimeRef.current);
      lastFrameTimeRef.current = now;

      let nextRemaining = remainingMsRef.current - delta;
      let didCompleteSet = false;
      let didMilestone = false;

      while (nextRemaining <= 0) {
        nextRemaining += SET_DURATION_MS;
        firedMilestonesRef.current.clear();
        didCompleteSet = true;
        onSetCompleteRef.current?.();
      }

      if (didCompleteSet) {
        fireFeedback(true);
      }

      const elapsedSec = (SET_DURATION_MS - nextRemaining) / 1000;
      for (const milestone of MILESTONE_ELAPSED_SECONDS) {
        if (elapsedSec >= milestone && !firedMilestonesRef.current.has(milestone)) {
          firedMilestonesRef.current.add(milestone);
          didMilestone = true;
        }
      }

      if (didMilestone && !didCompleteSet) {
        fireFeedback(false);
      }

      remainingMsRef.current = nextRemaining;
      setRemainingMs(nextRemaining);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [status, fireFeedback]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        pauseFromOverlay();
      }
    };

    const handleWindowBlur = () => {
      pauseFromOverlay();
    };

    const handlePageHide = () => {
      pauseFromOverlay();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [pauseFromOverlay]);

  const displaySeconds = Math.min(60, Math.max(1, Math.ceil(remainingMs / 1000)));
  const isRedPhase = displaySeconds <= 15;
  const progress = remainingMs / SET_DURATION_MS;

  return {
    status,
    remainingMs,
    displaySeconds,
    isRedPhase,
    progress,
    vibePulseKey,
    toggleStartPauseResume,
    reset,
  };
}
