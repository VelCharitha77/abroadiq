"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Activity,
  Target,
  Brain,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { getEvalMetrics } from "@/lib/api";
import type { EvalResult, EvalMetrics } from "@/lib/types";
import { formatPercent, formatDuration } from "@/lib/utils";

const METRIC_CONFIG: {
  key: keyof EvalMetrics;
  label: string;
  icon: React.ElementType;
  color: string;
  bgColor: string;
  radarColor: string;
}[] = [
  {
    key: "faithfulness",
    label: "Faithfulness",
    icon: Target,
    color: "text-ocean-400",
    bgColor: "bg-ocean-50 dark:bg-ocean-600/20",
    radarColor: "#2B6B8A",
  },
  {
    key: "answer_relevancy",
    label: "Relevancy",
    icon: Activity,
    color: "text-terracotta-400",
    bgColor: "bg-terracotta-50 dark:bg-terracotta-600/20",
    radarColor: "#C75B2A",
  },
  {
    key: "context_precision",
    label: "Precision",
    icon: BarChart3,
    color: "text-sage-400",
    bgColor: "bg-sage-50 dark:bg-sage-500/20",
    radarColor: "#6E8A69",
  },
  {
    key: "context_recall",
    label: "Recall",
    icon: Brain,
    color: "text-forest-300",
    bgColor: "bg-forest-50 dark:bg-forest-600/20",
    radarColor: "#5A7D55",
  },
];

function getScoreIndicator(score: number): {
  label: string;
  colorClass: string;
} {
  if (score >= 0.9) return { label: "Excellent", colorClass: "text-sage-400" };
  if (score >= 0.7) return { label: "Good", colorClass: "text-ocean-400" };
  if (score >= 0.5) return { label: "Fair", colorClass: "text-terracotta-300" };
  return { label: "Poor", colorClass: "text-terracotta-500" };
}

// SVG Radar/Spider chart component
function RadarChart({ metrics }: { metrics: EvalMetrics }) {
  const cx = 150;
  const cy = 150;
  const maxR = 110;
  const levels = 5;
  const keys = METRIC_CONFIG.map((m) => m.key);
  const n = keys.length;
  const angleStep = (2 * Math.PI) / n;
  const startAngle = -Math.PI / 2; // start from top

  // Get vertex position for a given index and radius
  const getPoint = (index: number, radius: number) => {
    const angle = startAngle + index * angleStep;
    return {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    };
  };

  // Build polygon path for a given set of values (0-1)
  const buildPath = (values: number[]) => {
    return values
      .map((v, i) => {
        const { x, y } = getPoint(i, v * maxR);
        return `${i === 0 ? "M" : "L"} ${x} ${y}`;
      })
      .join(" ") + " Z";
  };

  // Grid levels
  const gridPaths = Array.from({ length: levels }, (_, l) => {
    const r = ((l + 1) / levels) * maxR;
    return buildPath(Array(n).fill((l + 1) / levels));
  });

  // Data path
  const values = keys.map((k) => metrics[k]);
  const dataPath = buildPath(values);

  return (
    <svg viewBox="0 0 300 300" className="w-full max-w-xs mx-auto">
      {/* Grid */}
      {gridPaths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={0.5}
          className="text-sand-300 dark:text-charcoal-50"
          opacity={0.6}
        />
      ))}

      {/* Axis lines */}
      {keys.map((_, i) => {
        const { x, y } = getPoint(i, maxR);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="currentColor"
            strokeWidth={0.5}
            className="text-sand-300 dark:text-charcoal-50"
            opacity={0.4}
          />
        );
      })}

      {/* Filled data area */}
      <motion.path
        d={dataPath}
        fill="rgba(199, 91, 42, 0.15)"
        stroke="#C75B2A"
        strokeWidth={2}
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        style={{ transformOrigin: `${cx}px ${cy}px` }}
      />

      {/* Data points */}
      {values.map((v, i) => {
        const { x, y } = getPoint(i, v * maxR);
        return (
          <motion.circle
            key={i}
            cx={x}
            cy={y}
            r={5}
            fill={METRIC_CONFIG[i].radarColor}
            stroke="white"
            strokeWidth={2}
            initial={{ opacity: 0, r: 0 }}
            animate={{ opacity: 1, r: 5 }}
            transition={{ delay: 0.3 + i * 0.1, duration: 0.3 }}
          />
        );
      })}

      {/* Labels */}
      {METRIC_CONFIG.map((m, i) => {
        const labelR = maxR + 24;
        const { x, y } = getPoint(i, labelR);
        return (
          <text
            key={m.key}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-forest-400 dark:fill-sand-300 text-[11px] font-body"
          >
            {m.label}
          </text>
        );
      })}

      {/* Score labels on data points */}
      {values.map((v, i) => {
        const { x, y } = getPoint(i, v * maxR);
        return (
          <text
            key={`val-${i}`}
            x={x}
            y={y - 12}
            textAnchor="middle"
            className="fill-forest-500 dark:fill-cream text-[10px] font-mono font-bold"
          >
            {formatPercent(v)}
          </text>
        );
      })}
    </svg>
  );
}

export default function AnalyticsPage() {
  const [evalData, setEvalData] = useState<EvalResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<
    Array<{
      timestamp: string;
      metrics: EvalMetrics;
      sampleSize: number;
      latencyMs: number;
    }>
  >([]);

  const fetchMetrics = useCallback(async () => {
    try {
      const data = await getEvalMetrics();
      setEvalData(data);
      // Add to history
      setHistory((prev) => [
        {
          timestamp: new Date().toISOString(),
          metrics: data.metrics,
          sampleSize: data.sample_size,
          latencyMs: data.latency_ms,
        },
        ...prev.slice(0, 9), // keep last 10
      ]);
    } catch (err) {
      console.error("Failed to fetch eval metrics:", err);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await fetchMetrics();
      setLoading(false);
    })();
  }, [fetchMetrics]);

  const handleRunEval = async () => {
    setRunning(true);
    await fetchMetrics();
    setRunning(false);
  };

  const avgScore = evalData
    ? (evalData.metrics.faithfulness +
        evalData.metrics.answer_relevancy +
        evalData.metrics.context_precision +
        evalData.metrics.context_recall) /
      4
    : 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex items-start justify-between flex-wrap gap-4"
      >
        <div>
          <h1 className="section-title mb-2 flex items-center gap-3">
            <BarChart3 className="text-terracotta-400" size={28} />
            Quality Analytics
          </h1>
          <p className="body-text">
            RAGAS evaluation metrics for RAG pipeline quality.
          </p>
        </div>
        <button
          onClick={handleRunEval}
          disabled={running}
          className="btn-primary disabled:opacity-60"
        >
          {running ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Running...
            </>
          ) : (
            <>
              <RefreshCw size={16} />
              Run Evaluation
            </>
          )}
        </button>
      </motion.div>

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="skeleton"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-6"
          >
            {/* Skeleton score cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="postcard-card p-5 space-y-3">
                  <div className="skeleton h-4 w-20" />
                  <div className="skeleton h-10 w-16" />
                  <div className="skeleton h-3 w-24" />
                </div>
              ))}
            </div>
            {/* Skeleton chart */}
            <div className="postcard-card p-8 flex items-center justify-center">
              <div className="skeleton h-64 w-64 rounded-full" />
            </div>
          </motion.div>
        ) : evalData ? (
          <motion.div
            key="data"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            {/* Score cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {METRIC_CONFIG.map((m, i) => {
                const score = evalData.metrics[m.key];
                const indicator = getScoreIndicator(score);
                const Icon = m.icon;

                return (
                  <motion.div
                    key={m.key}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.08 }}
                    className={`postcard-card p-5 ${m.bgColor}`}
                  >
                    <div className="flex items-center gap-2 mb-3">
                      <Icon size={16} className={m.color} />
                      <span className="text-sm font-body text-forest-400 dark:text-sand-300">
                        {m.label}
                      </span>
                    </div>
                    <p className={`font-display text-3xl font-bold ${m.color}`}>
                      {formatPercent(score)}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex-1 h-2 bg-sand-200 dark:bg-charcoal-50 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ backgroundColor: m.radarColor }}
                          initial={{ width: 0 }}
                          animate={{ width: `${score * 100}%` }}
                          transition={{ duration: 0.6, delay: i * 0.08 }}
                        />
                      </div>
                      <span className={`text-xs font-mono font-semibold ${indicator.colorClass}`}>
                        {indicator.label}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Overall score + Radar chart row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Radar chart */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="postcard-card p-6"
              >
                <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream mb-4 text-center">
                  RAGAS Score Distribution
                </h2>
                <RadarChart metrics={evalData.metrics} />
              </motion.div>

              {/* Overall summary */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3 }}
                className="postcard-card p-6 flex flex-col justify-center items-center text-center space-y-4"
              >
                <p className="text-sm font-mono text-sand-400 dark:text-charcoal-50 uppercase tracking-wider">
                  Overall Score
                </p>
                <div className="relative w-32 h-32">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="8"
                      className="text-sand-200 dark:text-charcoal-50"
                    />
                    <motion.circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="#C75B2A"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={`${avgScore * 264} 264`}
                      initial={{ strokeDasharray: "0 264" }}
                      animate={{ strokeDasharray: `${avgScore * 264} 264` }}
                      transition={{ duration: 1, ease: "easeOut" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
                      {formatPercent(avgScore)}
                    </span>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className={`text-sm font-semibold ${getScoreIndicator(avgScore).colorClass}`}>
                    {getScoreIndicator(avgScore).label}
                  </p>
                  <p className="text-xs font-mono text-sand-400 dark:text-charcoal-50">
                    {evalData.sample_size} samples evaluated in {formatDuration(evalData.latency_ms)}
                  </p>
                </div>
              </motion.div>
            </div>

            {/* Recent evaluation results table */}
            {evalData.results && evalData.results.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="postcard-card overflow-hidden"
              >
                <div className="p-5 border-b border-sand-200 dark:border-charcoal-50">
                  <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream">
                    Evaluation Details
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-sand-50 dark:bg-charcoal-200">
                        <th className="text-left px-5 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Question
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Faith.
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Relev.
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Prec.
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Recall
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {evalData.results.map((row, i) => (
                        <tr
                          key={i}
                          className="border-t border-sand-100 dark:border-charcoal-100 hover:bg-sand-50/50 dark:hover:bg-charcoal-200/50 transition-colors"
                        >
                          <td className="px-5 py-3 text-sm font-body text-forest-400 dark:text-sand-300 max-w-xs truncate">
                            {row.question}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`font-mono text-sm font-semibold ${
                                getScoreIndicator(row.scores.faithfulness).colorClass
                              }`}
                            >
                              {formatPercent(row.scores.faithfulness)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`font-mono text-sm font-semibold ${
                                getScoreIndicator(row.scores.answer_relevancy).colorClass
                              }`}
                            >
                              {formatPercent(row.scores.answer_relevancy)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`font-mono text-sm font-semibold ${
                                getScoreIndicator(row.scores.context_precision).colorClass
                              }`}
                            >
                              {formatPercent(row.scores.context_precision)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`font-mono text-sm font-semibold ${
                                getScoreIndicator(row.scores.context_recall).colorClass
                              }`}
                            >
                              {formatPercent(row.scores.context_recall)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {/* Run history */}
            {history.length > 1 && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="postcard-card overflow-hidden"
              >
                <div className="p-5 border-b border-sand-200 dark:border-charcoal-50">
                  <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream">
                    Recent Runs
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-sand-50 dark:bg-charcoal-200">
                        <th className="text-left px-5 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Timestamp
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Samples
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Latency
                        </th>
                        <th className="text-center px-3 py-3 text-xs font-mono font-semibold text-sand-500 dark:text-sand-400 uppercase tracking-wider">
                          Avg Score
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((run, i) => {
                        const avg =
                          (run.metrics.faithfulness +
                            run.metrics.answer_relevancy +
                            run.metrics.context_precision +
                            run.metrics.context_recall) /
                          4;
                        return (
                          <tr
                            key={i}
                            className="border-t border-sand-100 dark:border-charcoal-100 hover:bg-sand-50/50 dark:hover:bg-charcoal-200/50 transition-colors"
                          >
                            <td className="px-5 py-3 text-sm font-mono text-forest-400 dark:text-sand-300">
                              {new Date(run.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="px-3 py-3 text-center text-sm font-mono text-forest-400 dark:text-sand-300">
                              {run.sampleSize}
                            </td>
                            <td className="px-3 py-3 text-center text-sm font-mono text-forest-400 dark:text-sand-300">
                              {formatDuration(run.latencyMs)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <span
                                className={`font-mono text-sm font-semibold ${
                                  getScoreIndicator(avg).colorClass
                                }`}
                              >
                                {formatPercent(avg)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16"
          >
            <BarChart3 size={48} className="mx-auto mb-4 text-sand-400" />
            <p className="section-title text-xl mb-2">No evaluation data</p>
            <p className="body-text mb-4">Run an evaluation to see quality metrics.</p>
            <button onClick={handleRunEval} className="btn-primary">
              <RefreshCw size={16} />
              Run Evaluation
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
