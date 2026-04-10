"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Check,
  AlertTriangle,
  DollarSign,
  Globe,
  Languages,
  ArrowRight,
  RefreshCw,
  SearchX,
  Loader2,
  GitCompare,
  ChevronRight,
  Info,
} from "lucide-react";

import { getRecommendations } from "@/lib/api";
import type { Recommendation, RecommendationResponse } from "@/lib/types";
import {
  formatCurrency,
  getScoreColor,
  getStoredUserId,
  visaDifficultyBadge,
} from "@/lib/utils";

/* ---------- pipeline steps ---------- */

const PIPELINE_STEPS = [
  "Searching programs",
  "Matching profile",
  "Estimating budgets",
  "Checking visas",
  "Scoring quality",
  "Generating insights",
] as const;

function PipelineLoader({ currentStep }: { currentStep: number }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-8">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
      >
        <Sparkles size={40} className="text-terracotta-400" />
      </motion.div>

      <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
        Building your recommendations
      </h2>

      <div className="w-full max-w-md flex flex-col gap-3">
        {PIPELINE_STEPS.map((step, i) => {
          const done = i < currentStep;
          const active = i === currentStep;

          return (
            <motion.div
              key={step}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.08 }}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-lg border transition-all duration-300 ${
                done
                  ? "border-sage-300 bg-sage-50 dark:bg-sage-500/10 dark:border-sage-400/30"
                  : active
                  ? "border-terracotta-300 bg-terracotta-50 dark:bg-terracotta-500/10 dark:border-terracotta-400/30"
                  : "border-sand-200 bg-white dark:bg-charcoal-200 dark:border-charcoal-50"
              }`}
            >
              {/* icon */}
              <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center">
                {done ? (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 15 }}
                  >
                    <Check size={18} className="text-sage-400" />
                  </motion.div>
                ) : active ? (
                  <Loader2
                    size={18}
                    className="text-terracotta-400 animate-spin"
                  />
                ) : (
                  <div className="w-2 h-2 rounded-full bg-sand-300 dark:bg-charcoal-50" />
                )}
              </div>

              {/* label */}
              <span
                className={`text-sm font-body ${
                  done
                    ? "text-sage-500 dark:text-sage-300 line-through"
                    : active
                    ? "text-terracotta-400 font-semibold"
                    : "text-forest-200 dark:text-sand-400"
                }`}
              >
                {step}
              </span>
            </motion.div>
          );
        })}
      </div>

      {/* progress bar */}
      <div className="w-full max-w-md h-1.5 bg-sand-200 dark:bg-charcoal-50 rounded-full overflow-hidden">
        <motion.div
          className="h-full bg-terracotta-400 rounded-full"
          initial={{ width: "0%" }}
          animate={{
            width: `${((currentStep + 1) / PIPELINE_STEPS.length) * 100}%`,
          }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

/* ---------- match score circle ---------- */

function MatchCircle({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const deg = pct * 3.6;
  const color =
    pct >= 80
      ? "#6E8A69"
      : pct >= 60
      ? "#4A9ABD"
      : pct >= 40
      ? "#E08A52"
      : "#C75B2A";

  return (
    <div
      className="relative flex-shrink-0 w-16 h-16 rounded-full flex items-center justify-center"
      style={{
        background: `conic-gradient(${color} ${deg}deg, #EDE5D6 ${deg}deg)`,
      }}
    >
      <div className="w-12 h-12 rounded-full bg-white dark:bg-charcoal-200 flex items-center justify-center">
        <span className={`text-sm font-bold font-mono ${getScoreColor(pct)}`}>
          {pct}%
        </span>
      </div>
    </div>
  );
}

/* ---------- judge quality badge ---------- */

function JudgeBadge({
  pass,
  average,
}: {
  pass: boolean;
  average: number;
}) {
  if (pass) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-body px-2 py-0.5 rounded-full bg-sage-50 text-sage-500 border border-sage-200 dark:bg-sage-500/10 dark:border-sage-400/30 dark:text-sage-300">
        <Check size={12} /> Quality verified
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-body px-2 py-0.5 rounded-full bg-terracotta-50 text-terracotta-500 border border-terracotta-200 dark:bg-terracotta-500/10 dark:border-terracotta-400/30 dark:text-terracotta-300">
      <AlertTriangle size={12} /> Review advised ({Math.round(average * 100)}%)
    </span>
  );
}

/* ---------- recommendation card ---------- */

function RecommendationCard({
  rec,
  index,
  checked,
  onToggle,
}: {
  rec: Recommendation;
  index: number;
  checked: boolean;
  onToggle: () => void;
}) {
  const visa = visaDifficultyBadge(rec.visa_type);
  const visaColors: Record<string, string> = {
    green:
      "bg-sage-50 text-sage-500 border-sage-200 dark:bg-sage-500/10 dark:text-sage-300 dark:border-sage-400/30",
    amber:
      "bg-terracotta-50 text-terracotta-400 border-terracotta-200 dark:bg-terracotta-500/10 dark:text-terracotta-300 dark:border-terracotta-400/30",
    red: "bg-terracotta-50 text-terracotta-600 border-terracotta-300 dark:bg-terracotta-500/15 dark:text-terracotta-200 dark:border-terracotta-500/30",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4, ease: "easeOut" }}
      className={`group relative rounded-xl border bg-white dark:bg-charcoal-200 p-5 transition-shadow duration-200 hover:shadow-lg ${
        checked
          ? "border-terracotta-300 ring-2 ring-terracotta-300/40 dark:border-terracotta-400 dark:ring-terracotta-400/30"
          : "border-sand-200 dark:border-charcoal-50"
      }`}
    >
      {/* rank badge */}
      <div className="absolute -top-3 -left-3 w-7 h-7 rounded-full bg-forest-400 dark:bg-forest-300 text-white text-xs font-bold flex items-center justify-center shadow">
        {index + 1}
      </div>

      <div className="flex flex-col sm:flex-row gap-5">
        {/* match circle */}
        <MatchCircle score={rec.match_score} />

        {/* content */}
        <div className="flex-1 min-w-0">
          {/* header row */}
          <div className="flex items-start justify-between gap-3 mb-2">
            <div>
              <h3 className="font-display text-lg font-bold text-forest-500 dark:text-cream">
                {rec.city}, {rec.country}
              </h3>
              <p className="text-sm text-forest-200 dark:text-sand-400 font-body">
                {rec.program_name}
              </p>
            </div>
            <JudgeBadge pass={rec.judge_pass} average={rec.judge_average} />
          </div>

          {/* explanation */}
          <p className="text-sm text-forest-400 dark:text-sand-300 font-body leading-relaxed mb-3">
            {rec.explanation}
          </p>

          {/* highlights */}
          {rec.highlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {rec.highlights.map((h) => (
                <span
                  key={h}
                  className="text-xs font-body px-2 py-0.5 rounded-full bg-ocean-50 text-ocean-500 dark:bg-ocean-500/10 dark:text-ocean-200 border border-ocean-100 dark:border-ocean-500/20"
                >
                  {h}
                </span>
              ))}
            </div>
          )}

          {/* caveat */}
          {rec.caveat && (
            <div className="flex items-start gap-1.5 mb-3">
              <Info size={14} className="text-terracotta-300 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-terracotta-400 dark:text-terracotta-200 font-body">
                {rec.caveat}
              </p>
            </div>
          )}

          {/* quick stats */}
          <div className="flex flex-wrap items-center gap-4 text-sm text-forest-300 dark:text-sand-400 font-body mb-4">
            <span className="inline-flex items-center gap-1.5">
              <DollarSign size={14} className="text-sage-400" />
              {formatCurrency(rec.estimated_monthly_cost)}/mo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe size={14} className="text-ocean-400" />
              <span
                className={`text-xs px-1.5 py-0.5 rounded border ${visaColors[visa.color]}`}
              >
                {visa.label} &middot; {rec.visa_type}
              </span>
            </span>
            {rec.cost_profile?.currency && (
              <span className="inline-flex items-center gap-1.5">
                <Languages size={14} className="text-terracotta-300" />
                {rec.cost_profile.currency}
              </span>
            )}
          </div>

          {/* action row */}
          <div className="flex items-center gap-3">
            <Link
              href={`/destination/${rec.destination_slug}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-body font-semibold rounded-lg bg-terracotta-400 text-white hover:bg-terracotta-500 transition-colors"
            >
              Deep Dive <ArrowRight size={14} />
            </Link>

            <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-body text-forest-300 dark:text-sand-400 select-none">
              <input
                type="checkbox"
                checked={checked}
                onChange={onToggle}
                className="w-4 h-4 rounded border-sand-300 dark:border-charcoal-50 text-terracotta-400 focus:ring-terracotta-300 accent-terracotta-400"
              />
              Compare
            </label>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/* ---------- error state ---------- */

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
      <AlertTriangle size={40} className="text-terracotta-400" />
      <h2 className="font-display text-xl font-bold text-forest-500 dark:text-cream">
        Something went wrong
      </h2>
      <p className="text-sm text-forest-300 dark:text-sand-400 font-body max-w-md">
        {message}
      </p>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-body font-semibold rounded-lg bg-terracotta-400 text-white hover:bg-terracotta-500 transition-colors"
      >
        <RefreshCw size={14} /> Try again
      </button>
    </div>
  );
}

/* ---------- empty state ---------- */

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
      <SearchX size={40} className="text-sand-400" />
      <h2 className="font-display text-xl font-bold text-forest-500 dark:text-cream">
        No recommendations yet
      </h2>
      <p className="text-sm text-forest-300 dark:text-sand-400 font-body max-w-md">
        Complete your profile so we can match you with the best study-abroad
        destinations.
      </p>
      <Link
        href="/"
        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-body font-semibold rounded-lg bg-terracotta-400 text-white hover:bg-terracotta-500 transition-colors"
      >
        Set up profile <ChevronRight size={14} />
      </Link>
    </div>
  );
}

/* ---------- page ---------- */

export default function RecommendPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [pipelineStep, setPipelineStep] = useState(0);
  const [data, setData] = useState<RecommendationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compared, setCompared] = useState<Set<string>>(new Set());

  const fetchRecs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setData(null);
    setPipelineStep(0);

    const userId = getStoredUserId();
    if (!userId) {
      setError("No user profile found. Please complete onboarding first.");
      setLoading(false);
      return;
    }

    // animate pipeline steps while request is in flight
    const interval = setInterval(() => {
      setPipelineStep((s) => {
        if (s < PIPELINE_STEPS.length - 1) return s + 1;
        return s;
      });
    }, 800);

    try {
      const res = await getRecommendations(userId);
      clearInterval(interval);
      // finish remaining steps quickly
      for (let i = 0; i < PIPELINE_STEPS.length; i++) {
        await new Promise((r) => setTimeout(r, 120));
        setPipelineStep(i);
      }
      setPipelineStep(PIPELINE_STEPS.length);
      // small delay before reveal
      await new Promise((r) => setTimeout(r, 300));
      setData(res);
    } catch (err) {
      clearInterval(interval);
      setError(
        err instanceof Error ? err.message : "Failed to load recommendations."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecs();
  }, [fetchRecs]);

  /* compare logic */
  const toggleCompare = (slug: string) => {
    setCompared((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else if (next.size < 4) {
        next.add(slug);
      }
      return next;
    });
  };

  const goCompare = () => {
    const slugs = Array.from(compared);
    const params = new URLSearchParams();
    slugs.forEach((s) => params.append("city", s));
    router.push(`/compare?${params.toString()}`);
  };

  /* ---------- render ---------- */

  return (
    <div className="space-y-6">
      {/* page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-forest-500 dark:text-cream">
            Your Recommendations
          </h1>
          <p className="text-sm text-forest-300 dark:text-sand-400 font-body mt-1">
            AI-curated destinations matched to your profile
          </p>
        </div>
        {data && (
          <button
            onClick={fetchRecs}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-body rounded-lg border border-sand-200 dark:border-charcoal-50 hover:bg-sand-100 dark:hover:bg-charcoal-100 transition-colors text-forest-400 dark:text-sand-300"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        )}
      </div>

      {/* metadata bar */}
      {data && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-wrap gap-4 text-xs font-body text-forest-200 dark:text-sand-500"
        >
          <span>
            {data.metadata.candidates_found} candidates evaluated
          </span>
          <span>
            {data.recommendations.length} recommendations
          </span>
          <span>{data.metadata.latency_ms}ms</span>
        </motion.div>
      )}

      {/* states */}
      {loading && <PipelineLoader currentStep={pipelineStep} />}

      {!loading && error && <ErrorState message={error} onRetry={fetchRecs} />}

      {!loading && !error && data && data.recommendations.length === 0 && (
        <EmptyState />
      )}

      {/* recommendation cards */}
      {!loading && !error && data && data.recommendations.length > 0 && (
        <div className="flex flex-col gap-6">
          {data.recommendations.map((rec, i) => (
            <RecommendationCard
              key={rec.destination_slug}
              rec={rec}
              index={i}
              checked={compared.has(rec.destination_slug)}
              onToggle={() => toggleCompare(rec.destination_slug)}
            />
          ))}
        </div>
      )}

      {/* floating compare button */}
      <AnimatePresence>
        {compared.size >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50"
          >
            <button
              onClick={goCompare}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-body font-bold rounded-full bg-forest-400 text-white shadow-xl hover:bg-forest-500 transition-colors"
            >
              <GitCompare size={16} />
              Compare Selected ({compared.size})
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
