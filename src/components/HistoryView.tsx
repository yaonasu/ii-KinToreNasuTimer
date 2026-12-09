import React, {useMemo, useRef, useState} from 'react';
import {Check, ChevronLeft, ChevronRight, Download, Minus, Plus} from 'lucide-react';
import {
  buildChartSeries,
  getLocalDateKey,
  getStoredHistoryCsv,
  HISTORY_SCALES,
  parseLocalDateKey,
  type ChartPoint,
  type DailyHistoryMap,
  type HistoryScale,
} from '../utils/historyStorage';

interface HistoryViewProps {
  historyMap: DailyHistoryMap;
  scale: HistoryScale;
  todayKey?: string;
  onChangeScale: (scale: HistoryScale) => void;
  onUpdateRecord: (dateKey: string, sets: number, weight: number | null) => void;
}

const CHART_WIDTH = 680;
const CHART_HEIGHT = 248;
const PAD_LEFT = 36;
const PAD_RIGHT = 46;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;
const FLICK_THRESHOLD_PX = 42;

export const HistoryView: React.FC<HistoryViewProps> = ({
  historyMap,
  scale,
  todayKey: todayKeyProp,
  onChangeScale,
  onUpdateRecord,
}) => {
  const todayKey = todayKeyProp ?? getLocalDateKey(new Date());
  const [periodOffset, setPeriodOffset] = useState<number>(0);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [setsInput, setSetsInput] = useState<string>(() =>
    String(historyMap[todayKey]?.sets ?? 0),
  );
  const [weightInput, setWeightInput] = useState<string>(() => {
    const w = historyMap[todayKey]?.weight;
    return w !== null && w !== undefined ? String(w) : '';
  });
  const [activePointId, setActivePointId] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<boolean>(false);
  const [dragOffsetPx, setDragOffsetPx] = useState<number>(0);

  const gestureRef = useRef<{
    startX: number;
    startY: number;
    active: boolean;
    didSwipe: boolean;
  }>({startX: 0, startY: 0, active: false, didSwipe: false});

  const summary = useMemo(
    () =>
      buildChartSeries(
        historyMap,
        scale,
        periodOffset,
        parseLocalDateKey(todayKey) ?? new Date(),
      ),
    [historyMap, scale, periodOffset, todayKey],
  );

  const yMaxSets = useMemo(() => {
    if (summary.maxSets <= 4) return 4;
    return Math.ceil(summary.maxSets / 4) * 4;
  }, [summary.maxSets]);

  const weightBounds = useMemo(() => {
    if (summary.minWeight === null || summary.maxWeight === null) {
      return null;
    }
    const span = summary.maxWeight - summary.minWeight;
    const pad = span < 1 ? 2 : Math.max(1, span * 0.25);
    const min = Math.max(0, Math.floor((summary.minWeight - pad) * 2) / 2);
    const max = Math.ceil((summary.maxWeight + pad) * 2) / 2;
    return {min, max: max <= min ? min + 2 : max};
  }, [summary.minWeight, summary.maxWeight]);

  const plotWidth = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

  const activePoint: ChartPoint | null = useMemo(() => {
    if (summary.points.length === 0) return null;
    if (activePointId) {
      const found = summary.points.find((p) => p.id === activePointId);
      if (found) return found;
    }
    const todayPoint = summary.points.find((p) => p.isToday);
    return todayPoint ?? summary.points[summary.points.length - 1] ?? null;
  }, [summary.points, activePointId]);

  const shiftPeriod = (delta: number) => {
    if (delta > 0 && !summary.canGoForward) return;
    setActivePointId(null);
    setPeriodOffset((prev) => prev + delta);
  };

  const handleScaleChange = (nextScale: HistoryScale) => {
    setActivePointId(null);
    setPeriodOffset(0);
    onChangeScale(nextScale);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    gestureRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      active: true,
      didSwipe: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active) return;
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      const damped = Math.max(-28, Math.min(28, dx * 0.28));
      setDragOffsetPx(damped);
    }
  };

  const finishGesture = (clientX: number, clientY: number) => {
    if (!gestureRef.current.active) return;
    const dx = clientX - gestureRef.current.startX;
    const dy = clientY - gestureRef.current.startY;
    gestureRef.current.active = false;
    setDragOffsetPx(0);

    if (Math.abs(dx) >= FLICK_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy)) {
      gestureRef.current.didSwipe = true;
      if (dx > 0) {
        shiftPeriod(-1);
      } else {
        shiftPeriod(1);
      }
    }
  };

  const handleSelectDate = (nextDate: string) => {
    setSelectedDate(nextDate);
    const existing = historyMap[nextDate];
    setSetsInput(String(existing?.sets ?? 0));
    setWeightInput(
      existing?.weight !== null && existing?.weight !== undefined ? String(existing.weight) : '',
    );
    setSavedFeedback(false);
  };

  const handleStepSets = (delta: number) => {
    const current = Math.max(0, Number.parseInt(setsInput || '0', 10) || 0);
    const next = Math.max(0, current + delta);
    setSetsInput(String(next));
    setSavedFeedback(false);
  };

  const handleStepWeight = (delta: number) => {
    const parsed = Number.parseFloat(weightInput);
    const base = Number.isFinite(parsed) && parsed > 0 ? parsed : 60;
    const next = Math.max(0, Math.round((base + delta) * 10) / 10);
    setWeightInput(next > 0 ? next.toFixed(1) : '');
    setSavedFeedback(false);
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedDate) return;

    const parsedSets = Math.max(0, Number.parseInt(setsInput || '0', 10) || 0);
    const trimmedWeight = weightInput.trim();
    const rawWeight = trimmedWeight === '' ? null : Number.parseFloat(trimmedWeight);
    const parsedWeight =
      rawWeight !== null && Number.isFinite(rawWeight) && rawWeight > 0
        ? Math.round(rawWeight * 10) / 10
        : null;

    onUpdateRecord(selectedDate, parsedSets, parsedWeight);
    setSetsInput(String(parsedSets));
    setWeightInput(parsedWeight !== null ? String(parsedWeight) : '');
    setSavedFeedback(true);
  };

  const handleDownloadCsv = () => {
    const csvContent = getStoredHistoryCsv(historyMap);
    const blob = new Blob(['\uFEFF' + csvContent], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ii-KinToreNasuTimer_history_${todayKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const recentEntries = useMemo(() => {
    return Object.entries(historyMap)
      .filter(([, rec]) => rec.sets > 0 || rec.weight !== null)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 12);
  }, [historyMap]);

  const shouldShowXAxisLabel = (index: number, total: number): boolean => {
    if (scale === '7d' || scale === '1y') return true;
    if (scale === '2w') return index % 2 === 0 || index === total - 1;
    if (scale === '1m') return index % 5 === 0 || index === total - 1;
    return index % 15 === 0 || index === total - 1;
  };

  const barStep = summary.points.length > 0 ? plotWidth / summary.points.length : plotWidth;
  const barWidth = Math.max(3, Math.min(34, barStep * 0.62));

  const weightPoints = useMemo(() => {
    if (!weightBounds) return [];
    const span = weightBounds.max - weightBounds.min;
    const coords: Array<{id: string; x: number; y: number; value: number}> = [];

    summary.points.forEach((point, index) => {
      if (point.weight === null) return;
      const x = PAD_LEFT + barStep * index + barStep / 2;
      const ratio = (point.weight - weightBounds.min) / span;
      const y = PAD_TOP + plotHeight * (1 - ratio);
      coords.push({id: point.id, x, y, value: point.weight});
    });
    return coords;
  }, [summary.points, weightBounds, barStep, plotHeight]);

  const weightPolylinePoints = useMemo(
    () => weightPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    [weightPoints],
  );

  return (
    <div className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-6 items-start">
        {/* Left: Dual-Axis Chart & Scale Selector */}
        <section className="rounded-3xl bg-[#1A0B26]/80 backdrop-blur-md border border-white/12 p-5 sm:p-6 space-y-5">
          {/* Scale Segmented Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-bold text-[#FAF5FF]">履歴グラフ</h2>
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#12061B]/90 border border-white/10 overflow-x-auto max-w-full"
              role="tablist"
              aria-label="表示スケール"
            >
              {HISTORY_SCALES.map((item) => {
                const isSelected = scale === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleScaleChange(item.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                      isSelected
                        ? 'bg-[#F59E0B] text-[#180A24]'
                        : 'text-white/75 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Period Navigation Bar (Supports Flick + Arrow Tap) */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              aria-label="前の期間へ"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-white/85 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#FAF5FF] tabular-nums">
              <span>{summary.periodLabel}</span>
              {periodOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActivePointId(null);
                    setPeriodOffset(0);
                  }}
                  className="text-xs text-[#FDE68A] hover:underline whitespace-nowrap shrink-0 px-1.5 py-0.5"
                >
                  {scale === '7d' ? '今週〜' : scale === '2w' ? '直近2週〜' : '今月1日〜'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              disabled={!summary.canGoForward}
              aria-label="次の期間へ"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-white/85 transition-colors disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Summary & Legend Row (Zero-Pill Unboxed Text) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#D8B4FE]/90 tabular-nums">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                合計 <strong className="text-[#FAF5FF] font-bold">{summary.totalSets}</strong> セット
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span>
                1日平均{' '}
                <strong className="text-[#FAF5FF] font-bold">
                  {summary.averagePerDay.toFixed(1)}
                </strong>{' '}
                セット
              </span>
              {summary.averageWeight !== null && (
                <>
                  <span aria-hidden="true" className="text-white/30">
                    ·
                  </span>
                  <span>
                    平均体重{' '}
                    <strong className="text-[#6EE7B7] font-bold">
                      {summary.averageWeight.toFixed(1)}
                    </strong>{' '}
                    kg
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#A855F7]" aria-hidden="true" />
                ターン数
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]" aria-hidden="true" />
                体重 (kg)
              </span>
            </div>
          </div>

          {/* Focused Point Readout */}
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/85 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 tabular-nums">
              <span>{activePoint.fullLabel}</span>
              <div className="flex items-center gap-3">
                <span className="font-bold text-[#FDE68A]">{activePoint.sets} ターン</span>
                <span aria-hidden="true" className="text-white/25">
                  /
                </span>
                <span className="font-bold text-[#6EE7B7]">
                  {activePoint.weight !== null ? `${activePoint.weight.toFixed(1)} kg` : '体重未記録'}
                </span>
              </div>
            </div>
          )}

          {/* Flick-Enabled Dual-Axis SVG Chart */}
          <div
            className="w-full overflow-hidden touch-pan-y cursor-grab active:cursor-grabbing select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => finishGesture(e.clientX, e.clientY)}
            onPointerCancel={() => {
              gestureRef.current.active = false;
              setDragOffsetPx(0);
            }}
          >
            <div
              className="transition-transform duration-150 ease-out"
              style={{transform: `translateX(${dragOffsetPx}px)`}}
            >
              <svg
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                className="w-full h-auto select-none"
                role="img"
                aria-label="ターン数と体重の推移グラフ（左右フリックで期間移動）"
              >
                {/* Horizontal Grid Lines + Left Sets Axis + Right Weight Axis */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = PAD_TOP + plotHeight * (1 - ratio);
                  const setsTick = Math.round(yMaxSets * ratio);
                  const weightTick =
                    weightBounds !== null
                      ? (weightBounds.min + (weightBounds.max - weightBounds.min) * ratio).toFixed(
                          1,
                        )
                      : null;

                  return (
                    <g key={ratio}>
                      <line
                        x1={PAD_LEFT}
                        y1={y}
                        x2={CHART_WIDTH - PAD_RIGHT}
                        y2={y}
                        stroke={ratio === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}
                        strokeWidth={1}
                      />
                      <text
                        x={PAD_LEFT - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="rgba(233, 213, 255, 0.65)"
                        fontSize="11"
                        className="tabular-nums"
                      >
                        {setsTick}
                      </text>
                      {weightTick !== null && (ratio === 0 || ratio === 0.5 || ratio === 1) && (
                        <text
                          x={CHART_WIDTH - PAD_RIGHT + 8}
                          y={y + 4}
                          textAnchor="start"
                          fill="rgba(110, 231, 183, 0.85)"
                          fontSize="11"
                          className="tabular-nums"
                        >
                          {weightTick}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Bars for Sets */}
                {summary.points.map((point, index) => {
                  const barHeight = yMaxSets > 0 ? (point.sets / yMaxSets) * plotHeight : 0;
                  const centerX = PAD_LEFT + barStep * index + barStep / 2;
                  const x = centerX - barWidth / 2;
                  const isSelected = activePoint?.id === point.id;

                  const fill =
                    isSelected || point.isToday
                      ? '#F59E0B'
                      : point.sets > 0
                        ? '#A855F7'
                        : 'rgba(255, 255, 255, 0.08)';

                  const visualHeight = point.sets > 0 ? Math.max(3, barHeight) : 2;
                  const visualY =
                    point.sets > 0
                      ? PAD_TOP + plotHeight - visualHeight
                      : PAD_TOP + plotHeight - 2;

                  return (
                    <g
                      key={point.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setActivePointId(point.id)}
                      onClick={() => {
                        if (gestureRef.current.didSwipe) {
                          gestureRef.current.didSwipe = false;
                          return;
                        }
                        setActivePointId(point.id);
                        if (point.dateKey) {
                          handleSelectDate(point.dateKey);
                        }
                      }}
                    >
                      <rect
                        x={PAD_LEFT + barStep * index}
                        y={PAD_TOP}
                        width={barStep}
                        height={plotHeight + 24}
                        fill="transparent"
                      />
                      <rect
                        x={x}
                        y={visualY}
                        width={barWidth}
                        height={visualHeight}
                        rx={Math.min(4, barWidth / 2)}
                        fill={fill}
                        opacity={isSelected ? 1 : 0.88}
                      />
                      {scale === '7d' && point.sets > 0 && (
                        <text
                          x={centerX}
                          y={Math.max(PAD_TOP + 10, visualY - 6)}
                          textAnchor="middle"
                          fill="#FAF5FF"
                          fontSize="11"
                          fontWeight="700"
                          className="tabular-nums"
                        >
                          {point.sets}
                        </text>
                      )}
                      {shouldShowXAxisLabel(index, summary.points.length) && (
                        <text
                          x={centerX}
                          y={CHART_HEIGHT - 10}
                          textAnchor="middle"
                          fill={point.isToday ? '#FDE68A' : 'rgba(233, 213, 255, 0.65)'}
                          fontSize="10"
                          className="tabular-nums"
                        >
                          {point.label}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Body Weight Polyline Overlay */}
                {weightPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#34D399"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={weightPolylinePoints}
                    className="pointer-events-none"
                  />
                )}

                {/* Body Weight Data Markers */}
                {weightPoints.map((wp) => {
                  const isFocused = activePoint?.id === wp.id;
                  return (
                    <circle
                      key={`w-${wp.id}`}
                      cx={wp.x}
                      cy={wp.y}
                      r={isFocused ? 5.5 : scale === '3m' ? 2.5 : 4}
                      fill={isFocused ? '#FDE68A' : '#34D399'}
                      stroke="#1A0B26"
                      strokeWidth={1.5}
                      className="pointer-events-none"
                    />
                  );
                })}
              </svg>
            </div>
            <p className="text-[11px] text-white/45 text-center mt-1">
              グラフを左右にフリックして期間を移動
            </p>
          </div>
        </section>

        {/* Right: Unified Date + Sets + Weight Editor & CSV Download */}
        <aside className="space-y-6">
          <form
            onSubmit={handleSave}
            className="rounded-3xl bg-[#1A0B26]/80 backdrop-blur-md border border-white/12 p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#FAF5FF]">記録の更新・追加</h3>
              <p className="text-xs leading-relaxed text-white/65">
                日付を選ぶと記録済みのターン数・体重が表示されます。変更して更新を押すと保存されます。
              </p>
            </div>

            {/* Single Date Input */}
            <div className="space-y-1.5">
              <label htmlFor="history-edit-date" className="block text-xs font-medium text-[#E9D5FF]">
                日付
              </label>
              <input
                id="history-edit-date"
                type="date"
                value={selectedDate}
                max={todayKey}
                onChange={(e) => handleSelectDate(e.target.value)}
                required
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#12061B] border border-white/15 text-sm text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
              />
            </div>

            {/* Sets / Turns Input */}
            <div className="space-y-1.5">
              <label htmlFor="history-edit-sets" className="block text-xs font-medium text-[#E9D5FF]">
                ターン数（完了セット数）
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStepSets(-1)}
                  aria-label="1ターン減らす"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="history-edit-sets"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={setsInput}
                  onChange={(e) => {
                    setSetsInput(e.target.value);
                    setSavedFeedback(false);
                  }}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#12061B] border border-white/15 text-center text-base font-bold text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                />
                <button
                  type="button"
                  onClick={() => handleStepSets(1)}
                  aria-label="1ターン増やす"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Weight Input Directly Below Turns Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="history-edit-weight"
                className="block text-xs font-medium text-[#6EE7B7]"
              >
                体重 (kg)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStepWeight(-0.1)}
                  aria-label="体重を0.1kg減らす"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="relative flex-1">
                  <input
                    id="history-edit-weight"
                    type="number"
                    min={0}
                    max={400}
                    step="0.1"
                    inputMode="decimal"
                    placeholder="未記録"
                    value={weightInput}
                    onChange={(e) => {
                      setWeightInput(e.target.value);
                      setSavedFeedback(false);
                    }}
                    className="w-full min-h-[44px] pl-3.5 pr-9 py-2 rounded-xl bg-[#12061B] border border-white/15 text-center text-base font-bold text-white placeholder:text-white/35 placeholder:font-normal tabular-nums focus:outline-none focus:ring-2 focus:ring-[#34D399]"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/55">
                    kg
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleStepWeight(0.1)}
                  aria-label="体重を0.1kg増やす"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#180A24] font-bold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {savedFeedback ? <Check className="w-4 h-4" /> : null}
              <span>{savedFeedback ? '更新しました' : '更新'}</span>
            </button>
          </form>

          {/* Recent Days List & CSV Export */}
          <section className="rounded-3xl bg-[#1A0B26]/80 backdrop-blur-md border border-white/12 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#E9D5FF]">最近の記録（タップで選択）</h3>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#FAF5FF] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSVダウンロード</span>
              </button>
            </div>

            {recentEntries.length === 0 ? (
              <p className="text-xs text-white/55 py-2">まだ記録はありません。</p>
            ) : (
              <ul className="divide-y divide-white/10 max-h-[260px] overflow-y-auto">
                {recentEntries.map(([dateKey, rec]) => {
                  const isCurrentSelected = dateKey === selectedDate;
                  return (
                    <li key={dateKey}>
                      <button
                        type="button"
                        onClick={() => handleSelectDate(dateKey)}
                        className={`w-full min-h-[44px] px-2 py-2 flex items-center justify-between gap-3 text-left text-sm transition-colors rounded-lg ${
                          isCurrentSelected
                            ? 'bg-white/10 text-[#FDE68A]'
                            : 'text-white/85 hover:bg-white/5'
                        }`}
                      >
                        <span className="tabular-nums font-medium shrink-0">
                          {dateKey.replace(/-/g, '/')}
                          {dateKey === todayKey ? '（今日）' : ''}
                        </span>
                        <span className="tabular-nums text-xs sm:text-sm font-bold text-right">
                          {rec.sets} ターン
                          {rec.weight !== null ? (
                            <span className="text-[#6EE7B7] font-semibold ml-2">
                              {rec.weight.toFixed(1)} kg
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
