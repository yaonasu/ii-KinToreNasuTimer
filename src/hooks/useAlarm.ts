import {useCallback, useEffect, useRef, useState} from 'react';
import {
  computeNextAlarmTimestamp,
  loadInitialAlarmConfig,
  saveAlarmConfig,
  type AlarmStatus,
} from '../utils/alarmStorage';
import {
  acquireAlarmVibration,
  releaseAlarmVibration,
  triggerVibrate,
} from '../utils/feedback';

const ALARM_PULSE_MS = 500;
const ALARM_INTERVAL_MS = 1000; // 500ms vibrate + 500ms pause
const ALARM_CYCLES = 15;
const ALARM_TOTAL_DURATION_MS = ALARM_INTERVAL_MS * ALARM_CYCLES; // 15s
const ALARM_CHECK_INTERVAL_MS = 250;
const MAX_FOREGROUND_DELAY_MS = 5_000;

export function useAlarm() {
  const initialRef = useRef(loadInitialAlarmConfig());
  const [hour, setHour] = useState<number>(initialRef.current.hour);
  const [minute, setMinute] = useState<number>(initialRef.current.minute);
  const [status, setStatus] = useState<AlarmStatus>(initialRef.current.status);
  const [targetTimestamp, setTargetTimestamp] = useState<number | null>(
    initialRef.current.targetTimestamp,
  );

  const statusRef = useRef<AlarmStatus>(status);
  const hourRef = useRef<number>(hour);
  const minuteRef = useRef<number>(minute);
  const targetTimestampRef = useRef<number | null>(targetTimestamp);
  const lastTriggeredTargetRef = useRef<number | null>(null);
  const hiddenSinceRef = useRef<number | null>(null);

  const ringIntervalRef = useRef<number | null>(null);
  const ringEndTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    hourRef.current = hour;
  }, [hour]);

  useEffect(() => {
    minuteRef.current = minute;
  }, [minute]);

  useEffect(() => {
    targetTimestampRef.current = targetTimestamp;
  }, [targetTimestamp]);

  const clearRingingTimers = useCallback(() => {
    if (ringIntervalRef.current !== null) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (ringEndTimeoutRef.current !== null) {
      window.clearTimeout(ringEndTimeoutRef.current);
      ringEndTimeoutRef.current = null;
    }
  }, []);

  const stopAlarm = useCallback(() => {
    clearRingingTimers();
    releaseAlarmVibration();

    statusRef.current = 'stopped';
    targetTimestampRef.current = null;
    hiddenSinceRef.current = null;
    setStatus('stopped');
    setTargetTimestamp(null);

    saveAlarmConfig({
      hour: hourRef.current,
      minute: minuteRef.current,
      status: 'stopped',
      targetTimestamp: null,
    });
  }, [clearRingingTimers]);

  const startRinging = useCallback(
    (firedTarget: number) => {
      if (lastTriggeredTargetRef.current === firedTarget) return;
      lastTriggeredTargetRef.current = firedTarget;

      clearRingingTimers();
      // Acquire exclusive vibration lock synchronously BEFORE emitting the first alarm pulse
      acquireAlarmVibration();

      statusRef.current = 'ringing';
      targetTimestampRef.current = null;
      setStatus('ringing');
      setTargetTimestamp(null);

      // Persist stopped state so reload mid-ringing will not re-fire
      saveAlarmConfig({
        hour: hourRef.current,
        minute: minuteRef.current,
        status: 'stopped',
        targetTimestamp: null,
      });

      let pulsesSent = 1;
      triggerVibrate(ALARM_PULSE_MS, 'alarm');

      ringIntervalRef.current = window.setInterval(() => {
        if (statusRef.current !== 'ringing') {
          clearRingingTimers();
          return;
        }
        pulsesSent += 1;
        if (pulsesSent <= ALARM_CYCLES) {
          triggerVibrate(ALARM_PULSE_MS, 'alarm');
        }
        if (pulsesSent >= ALARM_CYCLES && ringIntervalRef.current !== null) {
          window.clearInterval(ringIntervalRef.current);
          ringIntervalRef.current = null;
        }
      }, ALARM_INTERVAL_MS);

      ringEndTimeoutRef.current = window.setTimeout(() => {
        clearRingingTimers();
        releaseAlarmVibration();
        statusRef.current = 'stopped';
        setStatus('stopped');
      }, ALARM_TOTAL_DURATION_MS);
    },
    [clearRingingTimers],
  );

  const updateTime = useCallback((nextHour: number, nextMinute: number) => {
    if (statusRef.current !== 'stopped') return;
    const clampedH = Math.min(23, Math.max(0, Math.floor(nextHour)));
    const clampedM = Math.min(59, Math.max(0, Math.floor(nextMinute)));
    hourRef.current = clampedH;
    minuteRef.current = clampedM;
    setHour(clampedH);
    setMinute(clampedM);

    saveAlarmConfig({
      hour: clampedH,
      minute: clampedM,
      status: 'stopped',
      targetTimestamp: null,
    });
  }, []);

  const toggleStartStop = useCallback(() => {
    if (statusRef.current !== 'stopped') {
      stopAlarm();
      return;
    }

    const nextTarget = computeNextAlarmTimestamp(hourRef.current, minuteRef.current, new Date());
    lastTriggeredTargetRef.current = null;
    hiddenSinceRef.current = typeof document !== 'undefined' && document.hidden ? Date.now() : null;
    statusRef.current = 'armed';
    targetTimestampRef.current = nextTarget;
    setStatus('armed');
    setTargetTimestamp(nextTarget);

    saveAlarmConfig({
      hour: hourRef.current,
      minute: minuteRef.current,
      status: 'armed',
      targetTimestamp: nextTarget,
    });
  }, [stopAlarm]);

  useEffect(() => {
    if (status !== 'armed') {
      hiddenSinceRef.current = null;
      return;
    }

    hiddenSinceRef.current = typeof document !== 'undefined' && document.hidden ? Date.now() : null;

    const evaluateAlarm = () => {
      if (statusRef.current !== 'armed') return;
      const target = targetTimestampRef.current;
      if (target === null) return;

      const now = Date.now();
      const isHidden = typeof document !== 'undefined' && document.hidden;

      if (isHidden) {
        if (hiddenSinceRef.current === null) {
          hiddenSinceRef.current = now;
        }
        return;
      }

      const wasHidden = hiddenSinceRef.current !== null;
      hiddenSinceRef.current = null;

      if (now < target) return;

      if (wasHidden || now - target > MAX_FOREGROUND_DELAY_MS) {
        stopAlarm();
        return;
      }

      startRinging(target);
    };

    const intervalId = window.setInterval(() => {
      evaluateAlarm();
    }, ALARM_CHECK_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (hiddenSinceRef.current === null) {
          hiddenSinceRef.current = Date.now();
        }
        return;
      }
      evaluateAlarm();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    evaluateAlarm();

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [status, startRinging, stopAlarm]);

  useEffect(() => {
    return () => {
      clearRingingTimers();
      releaseAlarmVibration();
    };
  }, [clearRingingTimers]);

  return {
    status,
    hour,
    minute,
    updateTime,
    toggleStartStop,
    stopAlarm,
  };
}
