import React from 'react';
import type {AlarmStatus} from '../utils/alarmStorage';

interface AlarmModalProps {
  status: AlarmStatus;
  hour: number;
  minute: number;
  onChangeTime: (hour: number, minute: number) => void;
  onToggleStartStop: () => void;
}

const HOURS = Array.from({length: 24}, (_, i) => i);
const MINUTES = Array.from({length: 60}, (_, i) => i);

export const AlarmModal: React.FC<AlarmModalProps> = ({
  status,
  hour,
  minute,
  onChangeTime,
  onToggleStartStop,
}) => {
  const isActive = status === 'armed' || status === 'ringing';

  return (
    <div className="relative z-10 flex-1 w-full max-w-xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
      <section
        className="rounded-3xl bg-[#1A0B26]/80 backdrop-blur-md border border-white/12 p-5 sm:p-6 space-y-6"
        aria-labelledby="alarm-screen-title"
      >
        <h2 id="alarm-screen-title" className="text-base sm:text-lg font-bold text-[#FAF5FF]">
          アラーム設定
        </h2>

        <div className="space-y-6">
          <div className="space-y-3">
            <label
              htmlFor="alarm-hour-select"
              className="block text-sm font-bold text-[#E9D5FF]"
            >
              次回のアラーム時刻
            </label>

            <div className="flex items-center justify-center gap-3">
              <select
                id="alarm-hour-select"
                aria-label="時（24時間制）"
                value={hour}
                disabled={isActive}
                onChange={(e) => onChangeTime(Number(e.target.value), minute)}
                className="min-h-[54px] px-4 py-2 rounded-2xl bg-[#12061B] border border-white/15 font-display text-3xl font-bold text-[#FAF5FF] tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-[#F59E0B] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}
                  </option>
                ))}
              </select>

              <span
                className="font-display text-3xl font-bold text-[#D8B4FE]"
                aria-hidden="true"
              >
                :
              </span>

              <select
                id="alarm-minute-select"
                aria-label="分"
                value={minute}
                disabled={isActive}
                onChange={(e) => onChangeTime(hour, Number(e.target.value))}
                className="min-h-[54px] px-4 py-2 rounded-2xl bg-[#12061B] border border-white/15 font-display text-3xl font-bold text-[#FAF5FF] tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-[#F59E0B] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {String(m).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleStartStop}
            className={`w-full min-h-[54px] px-6 py-3 rounded-2xl text-base font-bold whitespace-nowrap active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              isActive
                ? 'bg-[#DC2626] hover:bg-[#EF4444] text-white shadow-lg shadow-[#DC2626]/25'
                : 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#180A24] shadow-lg shadow-[#F59E0B]/25'
            }`}
          >
            {isActive ? '停止' : '開始'}
          </button>

          <p className="text-xs leading-relaxed text-white/65">
            ※ アプリ非表示中・終了中はアラームの動作を保証できません。バイブレーション非対応端末では振動しません。
          </p>
        </div>
      </section>
    </div>
  );
};
