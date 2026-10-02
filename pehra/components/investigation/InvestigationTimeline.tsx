"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";

const transactions = [
  {
    minute: 2,
    time: "14:31:04",
    amount: "₹48,500",
    mode: "UPI",
    flow: "ACC-784291 → ACC-190472",
  },
  {
    minute: 5,
    time: "14:34:19",
    amount: "₹22,000",
    mode: "IMPS",
    flow: "ACC-190472 → ACC-562813",
  },
  {
    minute: 8,
    time: "14:36:51",
    amount: "₹19,200",
    mode: "UPI",
    flow: "ACC-190472 → ACC-562813",
  },
  {
    minute: 13,
    time: "14:41:08",
    amount: "₹38,900",
    mode: "UPI",
    flow: "ACC-562813 → ACC-931604",
  },
  {
    minute: 18,
    time: "14:46:27",
    amount: "₹2,100",
    mode: "UPI",
    flow: "ACC-562813 → WALLET-8821",
  },
  {
    minute: 26,
    time: "14:54:12",
    amount: "₹3,400",
    mode: "IMPS",
    flow: "ACC-447201 → ACC-774512",
  },
];

const MAX_MINUTE = 30;

export default function InvestigationTimeline() {
  const [minute, setMinute] = useState(13);
  const [playing, setPlaying] = useState(false);

  /* ---------------- PLAYBACK ---------------- */

  useEffect(() => {
    if (!playing) return;

    const timer = setInterval(() => {
      setMinute((prev) => {
        if (prev >= MAX_MINUTE) {
          setPlaying(false);
          return MAX_MINUTE;
        }

        return prev + 1;
      });
    }, 350);

    return () => clearInterval(timer);
  }, [playing]);

  /* ---------------- VISIBLE TRANSACTIONS ---------------- */

  const visibleTransactions = useMemo(() => {
    return transactions.filter(
      (transaction) => transaction.minute <= minute
    );
  }, [minute]);

  /* ---------------- CURRENT TRANSACTION ---------------- */

  const currentTransaction = useMemo(() => {
    return [...transactions]
      .reverse()
      .find((transaction) => transaction.minute <= minute);
  }, [minute]);

  /* ---------------- SLIDER ---------------- */

  const handleSliderChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const value = Number(event.target.value);

    setPlaying(false);
    setMinute(value);
  };

  /* ---------------- BUTTONS ---------------- */

  const previousMinute = () => {
    setPlaying(false);
    setMinute((prev) => Math.max(0, prev - 1));
  };

  const nextMinute = () => {
    setPlaying(false);
    setMinute((prev) => Math.min(MAX_MINUTE, prev + 1));
  };

  const resetTimeline = () => {
    setPlaying(false);
    setMinute(0);
  };

  const togglePlay = () => {
    if (minute >= MAX_MINUTE) {
      setMinute(0);
      setPlaying(true);
      return;
    }

    setPlaying((prev) => !prev);
  };

  const progress = (minute / MAX_MINUTE) * 100;

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">

      {/* ================================================= */}
      {/* HEADER */}
      {/* ================================================= */}

      <div className="flex flex-col justify-between gap-4 border-b border-white/10 px-5 py-4 md:flex-row md:items-center">

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cyan-400/60">
            Temporal Analysis
          </p>

          <h2 className="mt-1 text-sm font-medium text-white">
            Transaction timeline
          </h2>

          <p className="mt-1 text-xs text-white/25">
            Replay suspicious fund movement minute-by-minute
          </p>
        </div>

        {/* CONTROLS */}

        <div className="flex items-center gap-2">

          <button
            type="button"
            onClick={previousMinute}
            className="rounded-lg border border-white/10 p-2.5 text-white/45 transition hover:bg-white/5 hover:text-white"
            title="Previous minute"
          >
            <ChevronLeft size={15} />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="flex min-w-[92px] items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-cyan-300"
          >
            {playing ? (
              <>
                <Pause size={13} />
                PAUSE
              </>
            ) : (
              <>
                <Play size={13} />
                PLAY
              </>
            )}
          </button>

          <button
            type="button"
            onClick={nextMinute}
            className="rounded-lg border border-white/10 p-2.5 text-white/45 transition hover:bg-white/5 hover:text-white"
            title="Next minute"
          >
            <ChevronRight size={15} />
          </button>

          <button
            type="button"
            onClick={resetTimeline}
            className="rounded-lg border border-white/10 p-2.5 text-white/45 transition hover:bg-white/5 hover:text-white"
            title="Reset timeline"
          >
            <RotateCcw size={14} />
          </button>

        </div>
      </div>

      <div className="p-5">

        {/* ================================================= */}
        {/* PLAYBACK INFO */}
        {/* ================================================= */}

        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div>

            <p className="font-mono text-[9px] uppercase tracking-wider text-white/25">
              Current Playback Position
            </p>

            <div className="mt-1 flex items-center gap-2">

              <Clock3
                size={15}
                className="text-cyan-400"
              />

              <span className="font-mono text-lg text-white">
                {currentTransaction
                  ? currentTransaction.time
                  : "14:29:04"}
              </span>

              <span className="rounded-md border border-cyan-400/10 bg-cyan-400/5 px-2 py-1 font-mono text-[9px] text-cyan-300">
                T+{minute} MIN
              </span>

            </div>

          </div>

          <div className="sm:text-right">

            <p className="font-mono text-[9px] uppercase tracking-wider text-white/25">
              Transactions Revealed
            </p>

            <p className="mt-1 font-mono text-lg text-cyan-300">
              {String(visibleTransactions.length).padStart(2, "0")}
              <span className="text-white/20"> / </span>
              {String(transactions.length).padStart(2, "0")}
            </p>

          </div>

        </div>

        {/* ================================================= */}
        {/* DAY MARKERS */}
        {/* ================================================= */}

        <div className="mb-3 flex justify-between font-mono text-[9px] text-white/25">
          <span>DAY 01</span>
          <span>DAY 05</span>
          <span>DAY 10</span>
          <span>DAY 15</span>
        </div>

        {/* ================================================= */}
        {/* SLIDER */}
        {/* ================================================= */}

        <div className="relative w-full">

          {/* BACKGROUND TRACK */}

          <div
            className="pointer-events-none absolute left-0 right-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-white/10"
          />

          {/* PROGRESS */}

          <div
            className="pointer-events-none absolute left-0 top-1/2 z-[1] h-2 -translate-y-1/2 rounded-full bg-cyan-400"
            style={{
              width: `${progress}%`,
            }}
          />

          {/* ACTUAL SLIDER */}

          <input
            id="transaction-timeline"
            type="range"
            min={0}
            max={MAX_MINUTE}
            step={1}
            value={minute}
            onChange={handleSliderChange}
            aria-label="Transaction timeline"
            className="timeline-slider relative z-10 block h-8 w-full cursor-pointer appearance-none bg-transparent"
          />

        </div>

        {/* ================================================= */}
        {/* TIME LABELS */}
        {/* ================================================= */}

        <div className="mt-2 flex justify-between font-mono text-[9px] text-white/20">

          <span>00:00</span>

          <span className="text-cyan-400/70">
            {String(minute).padStart(2, "0")}:00
          </span>

          <span>30:00</span>

        </div>

        {/* ================================================= */}
        {/* EVENT MARKERS */}
        {/* ================================================= */}

        <div className="relative mt-3 h-4">

          {transactions.map((transaction) => {
            const left =
              (transaction.minute / MAX_MINUTE) * 100;

            const revealed =
              transaction.minute <= minute;

            return (
              <button
                type="button"
                key={transaction.time}
                onClick={() => {
                  setPlaying(false);
                  setMinute(transaction.minute);
                }}
                className="group absolute top-0 -translate-x-1/2"
                style={{
                  left: `${left}%`,
                }}
                title={`${transaction.time} — ${transaction.amount}`}
              >

                <span
                  className={`block h-2 w-2 rounded-full border transition-all ${
                    revealed
                      ? "border-cyan-300 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,.7)]"
                      : "border-white/20 bg-white/10"
                  }`}
                />

                <span className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded bg-black/80 px-2 py-1 font-mono text-[8px] text-white/60 opacity-0 transition group-hover:opacity-100">
                  {transaction.time}
                </span>

              </button>
            );
          })}

        </div>

        {/* ================================================= */}
        {/* TRANSACTION CARDS */}
        {/* ================================================= */}

        <div className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">

          {transactions.map((transaction) => {

            const visible =
              transaction.minute <= minute;

            return (
              <button
                type="button"
                key={transaction.time}
                onClick={() => {
                  setPlaying(false);
                  setMinute(transaction.minute);
                }}
                className={`rounded-xl border p-4 text-left transition-all duration-300 ${
                  visible
                    ? "border-cyan-400/15 bg-cyan-400/[0.035] hover:border-cyan-400/30"
                    : "border-white/5 bg-black/10 opacity-35 hover:opacity-60"
                }`}
              >

                <div className="flex items-center justify-between">

                  <span
                    className={`font-mono text-[10px] ${
                      visible
                        ? "text-cyan-300"
                        : "text-white/30"
                    }`}
                  >
                    {transaction.time}
                  </span>

                  <span className="rounded-md border border-white/5 px-2 py-1 font-mono text-[8px] text-white/25">
                    {transaction.mode}
                  </span>

                </div>

                <p className="mt-4 text-lg font-medium text-white">
                  {transaction.amount}
                </p>

                <p className="mt-2 truncate font-mono text-[9px] text-white/30">
                  {transaction.flow}
                </p>

                <div className="mt-4 flex items-center justify-between">

                  <div className="flex items-center gap-2">

                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        visible
                          ? "animate-pulse bg-cyan-400"
                          : "bg-white/15"
                      }`}
                    />

                    <span
                      className={`font-mono text-[8px] uppercase tracking-wider ${
                        visible
                          ? "text-cyan-400/70"
                          : "text-white/20"
                      }`}
                    >
                      {visible ? "Detected" : "Pending"}
                    </span>

                  </div>

                  <span className="font-mono text-[8px] text-white/15">
                    T+{transaction.minute}M
                  </span>

                </div>

              </button>
            );
          })}

        </div>

      </div>

      {/* ================================================= */}
      {/* SLIDER STYLING */}
      {/* ================================================= */}

      <style jsx>{`
        .timeline-slider {
          position: relative;
          z-index: 10;
        }

        .timeline-slider::-webkit-slider-runnable-track {
          height: 8px;
          background: transparent;
          border-radius: 9999px;
          cursor: pointer;
        }

        .timeline-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 22px;
          height: 22px;
          margin-top: -7px;
          border-radius: 50%;
          border: 3px solid #67e8f9;
          background: #080d15;
          box-shadow: 0 0 18px rgba(34, 211, 238, 0.7);
          cursor: grab;
        }

        .timeline-slider::-webkit-slider-thumb:active {
          cursor: grabbing;
        }

        .timeline-slider::-moz-range-track {
          height: 8px;
          background: transparent;
          border-radius: 9999px;
          cursor: pointer;
        }

        .timeline-slider::-moz-range-thumb {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          border: 3px solid #67e8f9;
          background: #080d15;
          box-shadow: 0 0 18px rgba(34, 211, 238, 0.7);
          cursor: grab;
        }

        .timeline-slider:focus {
          outline: none;
        }

        .timeline-slider:focus-visible {
          outline: 2px solid rgba(34, 211, 238, 0.4);
          outline-offset: 3px;
          border-radius: 9999px;
        }
      `}</style>

    </section>
  );
}