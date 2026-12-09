export type HistoryScale = '7d' | '2w' | '1m' | '3m' | '1y';

export interface DailyRecord {
  sets: number;
  weight: number | null;
}

export type DailyHistoryMap = Record<string, DailyRecord>;

export interface ChartPoint {
  id: string;
  label: string;
  fullLabel: string;
  dateKey?: string;
  sets: number;
  weight: number | null;
  isToday: boolean;
}

export interface ChartSummary {
  points: ChartPoint[];
  periodLabel: string;
  totalSets: number;
  averagePerDay: number;
  maxSets: number;
  minWeight: number | null;
  maxWeight: number | null;
  averageWeight: number | null;
  canGoForward: boolean;
}

export const HISTORY_SCALES: Array<{id: HistoryScale; label: string}> = [
  {id: '7d', label: '7日'},
  {id: '2w', label: '2週'},
  {id: '1m', label: '1ヶ月'},
  {id: '3m', label: '3ヶ月'},
  {id: '1y', label: '1年'},
];

const LEGACY_JSON_HISTORY_STORAGE_KEY = 'ii_kintore_timer_history_v1';
const LEGACY_CSV_HISTORY_STORAGE_KEY = 'ii_kintore_timer_records_csv_v1';
const LEGACY_LAST_SCALE_STORAGE_KEY = 'ii_kintore_timer_history_scale_v1';
const CSV_HISTORY_STORAGE_KEY = 'ii_kintore_nasu_timer_records_csv_v1';
const LAST_SCALE_STORAGE_KEY = 'ii_kintore_nasu_timer_history_scale_v1';
const CSV_HEADER = 'date,sets,weight_kg';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function serializeHistoryToCsv(map: DailyHistoryMap): string {
  const rows = Object.entries(map)
    .filter(([key, rec]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && (rec.sets > 0 || rec.weight !== null))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, rec]) => {
      const setsStr = String(Math.max(0, Math.floor(rec.sets)));
      const weightStr =
        rec.weight !== null && Number.isFinite(rec.weight) ? String(rec.weight) : '';
      return `${dateKey},${setsStr},${weightStr}`;
    });

  return [CSV_HEADER, ...rows].join('\n');
}

export function parseHistoryFromCsv(csvText: string): DailyHistoryMap {
  const map: DailyHistoryMap = {};
  const lines = csvText.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.toLowerCase().startsWith('date,')) continue;

    const parts = line.split(',');
    const dateKey = parts[0]?.trim() ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;

    const rawSets = Number.parseInt(parts[1]?.trim() ?? '0', 10);
    const sets = Number.isFinite(rawSets) ? Math.max(0, rawSets) : 0;

    const rawWeightStr = parts[2]?.trim() ?? '';
    let weight: number | null = null;
    if (rawWeightStr !== '') {
      const parsedWeight = Number.parseFloat(rawWeightStr);
      if (Number.isFinite(parsedWeight) && parsedWeight > 0) {
        weight = Math.round(parsedWeight * 10) / 10;
      }
    }

    if (sets > 0 || weight !== null) {
      map[dateKey] = {sets, weight};
    }
  }

  return map;
}

export function loadHistoryMap(): DailyHistoryMap {
  try {
    const csvRaw = localStorage.getItem(CSV_HISTORY_STORAGE_KEY);
    if (csvRaw !== null) {
      return parseHistoryFromCsv(csvRaw);
    }

    const legacyCsvRaw = localStorage.getItem(LEGACY_CSV_HISTORY_STORAGE_KEY);
    if (legacyCsvRaw !== null) {
      const migrated = parseHistoryFromCsv(legacyCsvRaw);
      saveHistoryMap(migrated);
      return migrated;
    }

    // One-time migration from legacy JSON storage if present
    const legacyRaw = localStorage.getItem(LEGACY_JSON_HISTORY_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Record<string, unknown>;
      const migrated: DailyHistoryMap = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(key) && typeof value === 'number' && Number.isFinite(value)) {
          const normalized = Math.max(0, Math.floor(value));
          if (normalized > 0) {
            migrated[key] = {sets: normalized, weight: null};
          }
        }
      }
      saveHistoryMap(migrated);
      return migrated;
    }
  } catch {
    // Ignore storage parse errors
  }
  return {};
}

export function saveHistoryMap(map: DailyHistoryMap): void {
  try {
    const csv = serializeHistoryToCsv(map);
    localStorage.setItem(CSV_HISTORY_STORAGE_KEY, csv);
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

export function getStoredHistoryCsv(map?: DailyHistoryMap): string {
  if (map) {
    return serializeHistoryToCsv(map);
  }
  try {
    const existing = localStorage.getItem(CSV_HISTORY_STORAGE_KEY);
    if (existing !== null) return existing;
  } catch {
    // Ignore storage read errors
  }
  return serializeHistoryToCsv(loadHistoryMap());
}

export function incrementHistoryForDate(
  dateKey: string,
  currentMap?: DailyHistoryMap,
): DailyHistoryMap {
  const base = currentMap ? {...currentMap} : loadHistoryMap();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return base;
  }
  const existing = base[dateKey] ?? {sets: 0, weight: null};
  base[dateKey] = {
    sets: existing.sets + 1,
    weight: existing.weight,
  };
  saveHistoryMap(base);
  return base;
}

export function incrementTodayHistory(currentMap?: DailyHistoryMap): DailyHistoryMap {
  return incrementHistoryForDate(getLocalDateKey(new Date()), currentMap);
}

export function setRecordForDate(
  dateKey: string,
  sets: number,
  weight: number | null,
  currentMap?: DailyHistoryMap,
): DailyHistoryMap {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return currentMap ?? loadHistoryMap();
  }

  const base = currentMap ? {...currentMap} : loadHistoryMap();
  const sanitizedSets = Math.max(0, Math.floor(sets));
  const sanitizedWeight =
    weight !== null && Number.isFinite(weight) && weight > 0
      ? Math.round(weight * 10) / 10
      : null;

  if (sanitizedSets === 0 && sanitizedWeight === null) {
    delete base[dateKey];
  } else {
    base[dateKey] = {
      sets: sanitizedSets,
      weight: sanitizedWeight,
    };
  }

  saveHistoryMap(base);
  return base;
}

export function loadLastHistoryScale(): HistoryScale {
  try {
    const raw =
      localStorage.getItem(LAST_SCALE_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_LAST_SCALE_STORAGE_KEY);
    if (raw === '7d' || raw === '2w' || raw === '1m' || raw === '3m' || raw === '1y') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return '7d';
}

export function saveLastHistoryScale(scale: HistoryScale): void {
  try {
    localStorage.setItem(LAST_SCALE_STORAGE_KEY, scale);
  } catch {
    // Ignore storage errors
  }
}

export function parseLocalDateKey(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, month, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function addDays(base: Date, offsetDays: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
}

/**
 * Adds calendar months without accumulating day-of-month drift when clamping to shorter months.
 * Anchors clamping to baseDate's original day-of-month on every calculation.
 */
export function addCalendarMonths(baseDate: Date, offsetMonths: number): Date {
  const baseYear = baseDate.getFullYear();
  const baseMonth = baseDate.getMonth();
  const baseDay = baseDate.getDate();

  const totalMonths = baseYear * 12 + baseMonth + offsetMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(baseDay, daysInTargetMonth);

  return new Date(targetYear, targetMonth, clampedDay);
}

function getSundayOnOrBefore(date: Date): Date {
  return addDays(date, -date.getDay());
}

function formatShortDate(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function formatFullDate(date: Date): string {
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function getPeriodStart(scale: HistoryScale, periodOffset: number, today: Date): Date {
  switch (scale) {
    case '7d': {
      const initialSunday = getSundayOnOrBefore(today);
      return addDays(initialSunday, periodOffset * 7);
    }
    case '2w': {
      const initialSunday = addDays(getSundayOnOrBefore(today), -7);
      return addDays(initialSunday, periodOffset * 7);
    }
    case '1m':
    case '3m':
    case '1y': {
      const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      return addCalendarMonths(currentMonthStart, periodOffset);
    }
  }
}

export function buildChartSeries(
  historyMap: DailyHistoryMap,
  scale: HistoryScale,
  periodOffset: number = 0,
  now: Date = new Date(),
): ChartSummary {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = getLocalDateKey(today);
  const startDate = getPeriodStart(scale, periodOffset, today);
  const canGoForward = periodOffset < 0;

  const points: ChartPoint[] = [];
  let totalSets = 0;
  let totalDays = 0;

  if (scale === '1y') {
    const startYear = startDate.getFullYear();
    const startMonth = startDate.getMonth();
    const currentYearMonth = `${today.getFullYear()}-${today.getMonth()}`;

    for (let i = 0; i < 12; i++) {
      const monthDate = new Date(startYear, startMonth + i, 1);
      const y = monthDate.getFullYear();
      const m = monthDate.getMonth();
      const prefix = `${y}-${String(m + 1).padStart(2, '0')}-`;

      let monthSets = 0;
      let weightSum = 0;
      let weightCount = 0;

      for (const [k, rec] of Object.entries(historyMap)) {
        if (k.startsWith(prefix)) {
          monthSets += rec.sets;
          if (rec.weight !== null) {
            weightSum += rec.weight;
            weightCount += 1;
          }
        }
      }

      const daysInMonth = new Date(y, m + 1, 0).getDate();
      totalDays += daysInMonth;
      totalSets += monthSets;

      points.push({
        id: `${y}-${m + 1}`,
        label: `${m + 1}月`,
        fullLabel: `${y}年${m + 1}月`,
        sets: monthSets,
        weight: weightCount > 0 ? Math.round((weightSum / weightCount) * 10) / 10 : null,
        isToday: `${y}-${m}` === currentYearMonth,
      });
    }

    const endMonthDate = new Date(startYear, startMonth + 11, 1);
    const periodLabel = `${startDate.getFullYear()}/${startDate.getMonth() + 1} 〜 ${endMonthDate.getFullYear()}/${endMonthDate.getMonth() + 1}`;
    const weights = points.map((p) => p.weight).filter((w): w is number => w !== null);

    return {
      points,
      periodLabel,
      totalSets,
      averagePerDay: totalDays > 0 ? totalSets / totalDays : 0,
      maxSets: points.reduce((max, p) => Math.max(max, p.sets), 0),
      minWeight: weights.length > 0 ? Math.min(...weights) : null,
      maxWeight: weights.length > 0 ? Math.max(...weights) : null,
      averageWeight:
        weights.length > 0
          ? Math.round((weights.reduce((sum, w) => sum + w, 0) / weights.length) * 10) / 10
          : null,
      canGoForward,
    };
  }

  let dayCount: number;
  if (scale === '7d') {
    dayCount = 7;
  } else if (scale === '2w') {
    dayCount = 14;
  } else if (scale === '1m') {
    dayCount = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0).getDate();
  } else {
    const endDateExclusive = new Date(startDate.getFullYear(), startDate.getMonth() + 3, 1);
    dayCount = Math.round(
      (endDateExclusive.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
    );
  }

  for (let i = 0; i < dayCount; i++) {
    const date = addDays(startDate, i);
    const key = getLocalDateKey(date);
    const rec = historyMap[key];
    const sets = rec?.sets ?? 0;
    const weight = rec?.weight ?? null;
    totalSets += sets;

    points.push({
      id: key,
      label: formatShortDate(date),
      fullLabel: formatFullDate(date),
      dateKey: key,
      sets,
      weight,
      isToday: key === todayKey,
    });
  }

  const endDate = addDays(startDate, dayCount - 1);
  const periodLabel = `${formatFullDate(startDate)} 〜 ${formatFullDate(endDate)}`;
  const weights = points.map((p) => p.weight).filter((w): w is number => w !== null);

  return {
    points,
    periodLabel,
    totalSets,
    averagePerDay: dayCount > 0 ? totalSets / dayCount : 0,
    maxSets: points.reduce((max, p) => Math.max(max, p.sets), 0),
    minWeight: weights.length > 0 ? Math.min(...weights) : null,
    maxWeight: weights.length > 0 ? Math.max(...weights) : null,
    averageWeight:
      weights.length > 0
        ? Math.round((weights.reduce((sum, w) => sum + w, 0) / weights.length) * 10) / 10
        : null,
    canGoForward,
  };
}
