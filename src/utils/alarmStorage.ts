export type AlarmStatus = 'stopped' | 'armed' | 'ringing';

export interface StoredAlarmConfig {
  hour: number;
  minute: number;
  status: 'stopped' | 'armed';
  targetTimestamp: number | null;
}

const ALARM_STORAGE_KEY = 'ii_kintore_nasu_timer_alarm_v1';

const DEFAULT_ALARM_CONFIG: StoredAlarmConfig = {
  hour: 7,
  minute: 0,
  status: 'stopped',
  targetTimestamp: null,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

export function computeNextAlarmTimestamp(
  hour: number,
  minute: number,
  now: Date = new Date(),
): number {
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hour,
    minute,
    0,
    0,
  );
  if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate.getTime();
}

export function saveAlarmConfig(config: StoredAlarmConfig): void {
  try {
    localStorage.setItem(ALARM_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

export function loadInitialAlarmConfig(nowMs: number = Date.now()): StoredAlarmConfig {
  try {
    const raw = localStorage.getItem(ALARM_STORAGE_KEY);
    if (!raw) return DEFAULT_ALARM_CONFIG;

    const parsed = JSON.parse(raw) as Partial<StoredAlarmConfig>;
    const hour = clampInt(parsed.hour, 0, 23, DEFAULT_ALARM_CONFIG.hour);
    const minute = clampInt(parsed.minute, 0, 59, DEFAULT_ALARM_CONFIG.minute);

    if (
      parsed.status === 'armed' &&
      typeof parsed.targetTimestamp === 'number' &&
      Number.isFinite(parsed.targetTimestamp)
    ) {
      if (parsed.targetTimestamp > nowMs) {
        return {
          hour,
          minute,
          status: 'armed',
          targetTimestamp: parsed.targetTimestamp,
        };
      }

      // Expired while app was closed: reset to stopped without ringing late
      const expiredReset: StoredAlarmConfig = {
        hour,
        minute,
        status: 'stopped',
        targetTimestamp: null,
      };
      saveAlarmConfig(expiredReset);
      return expiredReset;
    }

    return {
      hour,
      minute,
      status: 'stopped',
      targetTimestamp: null,
    };
  } catch {
    return DEFAULT_ALARM_CONFIG;
  }
}
