import React from 'react';
import type {TimerStatus} from '../hooks/useKintoreTimer';

interface EggplantTimerRingProps {
  displaySeconds: number;
  progress: number;
  isRedPhase: boolean;
  status: TimerStatus;
  vibePulseKey: number;
}

const SVG_SIZE = 320;
const CENTER = SVG_SIZE / 2;
const RADIUS = 134;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const WARNING_PURPLE = '#581C87';
const OUTLINE_PX = 1.6; // 1.2pt = 1.6 CSS px

export const EggplantTimerRing: React.FC<EggplantTimerRingProps> = ({
  displaySeconds,
  progress,
  isRedPhase: isWarningPhase,
  status,
  vibePulseKey,
}) => {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const strokeDashoffset = CIRCUMFERENCE * (1 - clampedProgress);

  const trackStrokeColor = 'rgba(216, 180, 254, 0.22)';
  const progressStrokeColor = isWarningPhase ? WARNING_PURPLE : '#F59E0B';

  return (
    <div
      className="relative flex items-center justify-center w-[264px] h-[264px] sm:w-[320px] sm:h-[320px] md:w-[348px] md:h-[348px] select-none"
      role="timer"
      aria-live="polite"
      aria-label={`残り ${displaySeconds} 秒`}
    >
      {/* Subtle 200ms pulse ring when vibration milestone fires */}
      {vibePulseKey > 0 && (
        <div
          key={vibePulseKey}
          className={`pointer-events-none absolute inset-3 rounded-full border-2 animate-vibe-ring ${
            isWarningPhase ? 'border-white' : 'border-[#F59E0B]'
          }`}
          aria-hidden="true"
        />
      )}

      {/* Soft dark aubergine backdrop inside the circle for guaranteed contrast over any photo */}
      <div
        className="absolute inset-5 rounded-full bg-[#13071D]/55 backdrop-blur-[2px]"
        aria-hidden="true"
      />

      <svg
        viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
        className="w-full h-full -rotate-90 drop-shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
        aria-hidden="true"
      >
        {isWarningPhase ? (
          <>
            {/* Layer 1 & 2: White outlines drawn first so they never cover the #581C87 core */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={6 + OUTLINE_PX * 2}
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={9 + OUTLINE_PX * 2}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
            />

            {/* Layer 3 & 4: Dark purple (#581C87) full circle & progress arc on top */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={WARNING_PURPLE}
              strokeWidth={6}
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS - 12}
              fill="none"
              stroke="rgba(255, 255, 255, 0.22)"
              strokeWidth={2}
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={WARNING_PURPLE}
              strokeWidth={9}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
            />
          </>
        ) : (
          <>
            {/* Normal >= 16s circle rendering (unchanged) */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={trackStrokeColor}
              strokeWidth={6}
              className="transition-colors duration-150"
            />

            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS - 12}
              fill="none"
              stroke="rgba(255, 255, 255, 0.14)"
              strokeWidth={2}
              className="transition-colors duration-150"
            />

            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={progressStrokeColor}
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke] duration-150"
            />
          </>
        )}
      </svg>

      {/* Centered Countdown Number */}
      <div className="absolute inset-0 flex items-center justify-center">
        {isWarningPhase ? (
          <div className="relative flex items-center justify-center">
            {/* Back stroke layer (3.2px centered = 1.6px exterior white outline) */}
            <span
              aria-hidden="true"
              className="font-display font-extrabold tabular-nums leading-none tracking-tight text-[6.25rem] sm:text-[7.5rem] md:text-[8.25rem] text-white select-none"
              style={{
                WebkitTextStroke: `${OUTLINE_PX * 2}px #FFFFFF`,
                paintOrder: 'stroke fill',
              }}
            >
              {displaySeconds}
            </span>
            {/* Front fill layer in dark purple (#581C87) */}
            <span className="absolute inset-0 flex items-center justify-center font-display font-extrabold tabular-nums leading-none tracking-tight text-[6.25rem] sm:text-[7.5rem] md:text-[8.25rem] text-[#581C87]">
              {displaySeconds}
            </span>
          </div>
        ) : (
          <span className="font-display font-extrabold tabular-nums leading-none tracking-tight text-[6.25rem] sm:text-[7.5rem] md:text-[8.25rem] text-[#FAF5FF] drop-shadow-[0_4px_20px_rgba(19,7,29,0.75)] transition-colors duration-150">
            {displaySeconds}
          </span>
        )}
        {status !== 'running' && (
          <span
            className={`absolute bottom-11 sm:bottom-14 text-xs sm:text-sm font-medium tracking-wider transition-colors duration-150 ${
              isWarningPhase
                ? 'text-white drop-shadow-[0_1px_6px_rgba(88,28,135,0.9)]'
                : 'text-[#D8B4FE]/85'
            }`}
          >
            {status === 'paused' ? '一時停止中' : '60秒 / 1セット'}
          </span>
        )}
      </div>
    </div>
  );
};
