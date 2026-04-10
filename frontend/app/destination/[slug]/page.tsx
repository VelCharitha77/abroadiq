"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { motion, useInView } from "framer-motion";
import {
  DollarSign,
  Shield,
  Globe,
  Languages,
  FileText,
  CheckSquare,
  Square,
  Play,
  Pause,
  Volume2,
  ChevronDown,
  ChevronUp,
  Star,
  Clock,
  MapPin,
  GraduationCap,
  ThumbsUp,
  ThumbsDown,
  Minus,
  ExternalLink,
  ArrowRight,
  AlertCircle,
  Loader2,
} from "lucide-react";

import {
  getDestination,
  estimateBudget,
  generateCityGuide,
  getPrograms,
  getDestinations,
  getCityGuideAudioUrl,
} from "@/lib/api";
import type {
  Destination,
  BudgetBreakdown,
  Program,
  CityGuideResult,
} from "@/lib/types";
import {
  formatCurrency,
  countryFlag,
  visaDifficultyBadge,
  sentimentEmoji,
} from "@/lib/utils";

// ---------------------------------------------------------------------------
// Animation helpers
// ---------------------------------------------------------------------------

const sectionVariants = {
  hidden: { opacity: 0, y: 32 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

function RevealSection({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  return (
    <motion.section
      ref={ref}
      variants={sectionVariants}
      initial="hidden"
      animate={inView ? "visible" : "hidden"}
      className={className}
    >
      {children}
    </motion.section>
  );
}

// ---------------------------------------------------------------------------
// Skeleton primitives
// ---------------------------------------------------------------------------

function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-lg bg-sand-200 dark:bg-charcoal-100 animate-shimmer bg-gradient-to-r from-sand-200 via-sand-100 to-sand-200 dark:from-charcoal-100 dark:via-charcoal-200 dark:to-charcoal-100 bg-[length:200%_100%] ${className}`}
    />
  );
}

function HeroSkeleton() {
  return (
    <div className="w-full rounded-2xl bg-gradient-to-br from-forest-400/40 to-ocean-400/40 p-8 md:p-14 space-y-4">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-6 w-32" />
      <div className="flex gap-3 pt-4">
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-5 space-y-3">
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

const LIFESTYLE_TABS = ["budget", "moderate", "comfortable"] as const;
type Lifestyle = (typeof LIFESTYLE_TABS)[number];

function CostOfLivingSection({
  slug,
}: {
  slug: string;
}) {
  const [lifestyle, setLifestyle] = useState<Lifestyle>("moderate");
  const [budgets, setBudgets] = useState<Record<string, BudgetBreakdown | null>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (budgets[lifestyle]) return;
    let cancelled = false;
    setLoading(true);
    estimateBudget(slug, lifestyle, 5)
      .then((data) => {
        if (!cancelled) setBudgets((prev) => ({ ...prev, [lifestyle]: data }));
      })
      .catch(() => {
        if (!cancelled) setBudgets((prev) => ({ ...prev, [lifestyle]: null }));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [slug, lifestyle, budgets]);

  const data = budgets[lifestyle];

  const rows = data
    ? [
        { label: "Rent", value: data.monthly.rent },
        { label: "Groceries", value: data.monthly.food_groceries },
        { label: "Transport", value: data.monthly.transport },
        { label: "Dining Out", value: data.monthly.food_dining_out },
        { label: "Utilities", value: data.monthly.utilities },
        { label: "Internet", value: data.monthly.internet },
        { label: "Entertainment", value: data.monthly.entertainment },
      ]
    : [];

  const maxValue = rows.length > 0 ? Math.max(...rows.map((r) => r.value)) : 1;

  return (
    <RevealSection className="space-y-5">
      <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
        Cost of Living
      </h2>

      {/* Lifestyle tabs */}
      <div className="flex gap-2">
        {LIFESTYLE_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setLifestyle(tab)}
            className={`px-4 py-2 rounded-full text-sm font-body font-medium capitalize transition-colors ${
              lifestyle === tab
                ? "bg-terracotta-400 text-white"
                : "bg-sand-100 dark:bg-charcoal-100 text-forest-400 dark:text-sand-300 hover:bg-sand-200 dark:hover:bg-charcoal-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center gap-3">
              <span className="w-28 text-sm font-body text-forest-400 dark:text-sand-300 shrink-0">
                {row.label}
              </span>
              <div className="flex-1 h-7 rounded-md bg-sand-100 dark:bg-charcoal-100 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(row.value / maxValue) * 100}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="h-full rounded-md bg-gradient-to-r from-ocean-300 to-ocean-400"
                />
              </div>
              <span className="w-20 text-right text-sm font-mono font-semibold text-forest-500 dark:text-cream">
                {formatCurrency(row.value)}
              </span>
            </div>
          ))}
          {/* Total */}
          <div className="flex items-center gap-3 pt-2 border-t border-sand-200 dark:border-charcoal-50">
            <span className="w-28 text-sm font-body font-bold text-forest-500 dark:text-cream shrink-0">
              Total / mo
            </span>
            <div className="flex-1" />
            <span className="w-20 text-right text-base font-mono font-bold text-terracotta-400">
              {formatCurrency(data.monthly.total)}
            </span>
          </div>

          {/* One-time costs */}
          <div className="mt-4 p-4 rounded-xl bg-sand-50 dark:bg-charcoal-200 space-y-2">
            <h4 className="text-sm font-body font-semibold text-forest-500 dark:text-cream">
              One-Time Costs
            </h4>
            <div className="grid grid-cols-3 gap-2 text-sm font-body">
              <div>
                <p className="text-forest-300 dark:text-sand-400">Flights</p>
                <p className="font-mono font-semibold text-forest-500 dark:text-cream">
                  {formatCurrency(data.one_time.round_trip_flights)}
                </p>
              </div>
              <div>
                <p className="text-forest-300 dark:text-sand-400">Visa Fees</p>
                <p className="font-mono font-semibold text-forest-500 dark:text-cream">
                  {formatCurrency(data.one_time.visa_fees)}
                </p>
              </div>
              <div>
                <p className="text-forest-300 dark:text-sand-400">Setup</p>
                <p className="font-mono font-semibold text-forest-500 dark:text-cream">
                  {formatCurrency(data.one_time.setup_costs)}
                </p>
              </div>
            </div>
          </div>

          {/* Total semester cost */}
          <div className="p-4 rounded-xl bg-forest-50 dark:bg-forest-600/30 flex items-center justify-between">
            <span className="font-body font-semibold text-forest-500 dark:text-cream">
              Total Semester Cost ({data.duration_months} months)
            </span>
            <span className="text-xl font-mono font-bold text-terracotta-400">
              {formatCurrency(data.total_cost)}
            </span>
          </div>
        </div>
      ) : (
        <p className="text-sm font-body text-forest-300 dark:text-sand-400">
          Cost data unavailable for this destination.
        </p>
      )}
    </RevealSection>
  );
}

function ProgramsSection({ city, country }: { city: string; country: string }) {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getPrograms({ country, limit: 10 })
      .then((res) => {
        if (!cancelled) {
          const cityPrograms = res.items.filter(
            (p) => p.city.toLowerCase() === city.toLowerCase()
          );
          setPrograms(cityPrograms.length > 0 ? cityPrograms : res.items.slice(0, 4));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [city, country]);

  return (
    <RevealSection className="space-y-5">
      <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
        Exchange Programs
      </h2>
      {loading ? (
        <div className="grid md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : programs.length === 0 ? (
        <p className="text-sm font-body text-forest-300 dark:text-sand-400">
          No programs found for this destination yet.
        </p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {programs.map((prog, i) => (
            <motion.div
              key={prog._id || i}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-5 hover:shadow-md transition-shadow bg-white dark:bg-charcoal-200"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-forest-500 dark:text-cream leading-snug">
                    {prog.program_name}
                  </h3>
                  <p className="text-sm font-body text-forest-300 dark:text-sand-400 mt-0.5">
                    {prog.university}
                  </p>
                </div>
                <GraduationCap size={20} className="text-terracotta-400 shrink-0 mt-1" />
              </div>

              <p className="text-sm font-body text-forest-400 dark:text-sand-300 mt-3 line-clamp-2">
                {prog.description}
              </p>

              <div className="flex flex-wrap gap-2 mt-3">
                <span className="px-2 py-0.5 text-xs font-mono rounded-full bg-ocean-50 dark:bg-ocean-600/20 text-ocean-400">
                  {prog.duration}
                </span>
                <span className="px-2 py-0.5 text-xs font-mono rounded-full bg-sage-50 dark:bg-sage-500/20 text-sage-500">
                  {prog.credits_transferable} credits
                </span>
                <span className="px-2 py-0.5 text-xs font-mono rounded-full bg-terracotta-50 dark:bg-terracotta-600/20 text-terracotta-400">
                  {formatCurrency(prog.tuition_cost_usd)}
                </span>
              </div>

              {prog.eligibility_requirements.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-body font-semibold text-forest-400 dark:text-sand-300 mb-1">
                    Eligibility
                  </p>
                  <ul className="space-y-0.5">
                    {prog.eligibility_requirements.slice(0, 3).map((req, j) => (
                      <li
                        key={j}
                        className="text-xs font-body text-forest-300 dark:text-sand-400 flex items-start gap-1.5"
                      >
                        <span className="mt-0.5 text-terracotta-300">&#x2022;</span>
                        {req}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {prog.url && (
                <a
                  href={prog.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 mt-3 text-xs font-body font-semibold text-ocean-400 hover:text-ocean-300 transition-colors"
                >
                  View Program <ExternalLink size={12} />
                </a>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </RevealSection>
  );
}

function VisaChecklistSection({
  visa,
}: {
  visa: Destination["visa_requirements"];
}) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  if (!visa) {
    return (
      <RevealSection className="space-y-5">
        <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
          Visa Checklist
        </h2>
        <p className="text-sm font-body text-forest-300 dark:text-sand-400">
          Visa information is not yet available for this destination.
        </p>
      </RevealSection>
    );
  }

  const badge = visaDifficultyBadge(visa.visa_type);
  const badgeColors: Record<string, string> = {
    green: "bg-sage-100 dark:bg-sage-500/20 text-sage-500",
    amber: "bg-terracotta-50 dark:bg-terracotta-600/20 text-terracotta-400",
    red: "bg-terracotta-100 dark:bg-terracotta-600/30 text-terracotta-500",
  };

  const toggleDoc = (idx: number) =>
    setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }));

  const steps = [
    "Gather required documents",
    "Complete online visa application",
    visa.interview_required ? "Schedule and attend visa interview" : null,
    "Pay visa fee",
    "Submit application and biometrics",
    "Wait for processing",
    "Receive visa and verify details",
  ].filter(Boolean) as string[];

  return (
    <RevealSection className="space-y-5">
      <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
        Visa Checklist
      </h2>

      {/* Visa overview */}
      <div className="flex flex-wrap gap-3">
        <span className={`px-3 py-1 text-sm font-mono rounded-full ${badgeColors[badge.color]}`}>
          {badge.label} &mdash; {visa.visa_type}
        </span>
        <span className="px-3 py-1 text-sm font-mono rounded-full bg-ocean-50 dark:bg-ocean-600/20 text-ocean-400">
          Processing: {visa.processing_time}
        </span>
        <span className="px-3 py-1 text-sm font-mono rounded-full bg-sand-100 dark:bg-charcoal-100 text-forest-400 dark:text-sand-300">
          Fee: {formatCurrency(visa.cost_usd)}
        </span>
      </div>

      {/* Document checklist */}
      <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-5 bg-white dark:bg-charcoal-200 space-y-3">
        <h3 className="text-sm font-body font-semibold text-forest-500 dark:text-cream">
          Required Documents
        </h3>
        {visa.required_documents.map((doc, i) => (
          <button
            key={i}
            onClick={() => toggleDoc(i)}
            className="flex items-start gap-2.5 w-full text-left group"
          >
            {checked[i] ? (
              <CheckSquare
                size={18}
                className="text-sage-400 shrink-0 mt-0.5"
              />
            ) : (
              <Square
                size={18}
                className="text-forest-200 dark:text-charcoal-50 shrink-0 mt-0.5 group-hover:text-forest-300"
              />
            )}
            <span
              className={`text-sm font-body transition-colors ${
                checked[i]
                  ? "line-through text-forest-200 dark:text-charcoal-50"
                  : "text-forest-400 dark:text-sand-300"
              }`}
            >
              {doc}
            </span>
          </button>
        ))}
      </div>

      {/* Step-by-step timeline */}
      <div className="space-y-0">
        <h3 className="text-sm font-body font-semibold text-forest-500 dark:text-cream mb-3">
          Application Timeline
        </h3>
        {steps.map((step, i) => (
          <div key={i} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className="w-7 h-7 rounded-full bg-ocean-100 dark:bg-ocean-600/30 flex items-center justify-center text-xs font-mono font-bold text-ocean-500 dark:text-ocean-200">
                {i + 1}
              </div>
              {i < steps.length - 1 && (
                <div className="w-px flex-1 bg-sand-200 dark:bg-charcoal-50 my-1" />
              )}
            </div>
            <p className="text-sm font-body text-forest-400 dark:text-sand-300 pb-4">
              {step}
            </p>
          </div>
        ))}
      </div>

      {/* Extra info */}
      <div className="flex flex-wrap gap-4 text-xs font-body text-forest-300 dark:text-sand-400">
        <span>Max stay: {visa.max_stay_duration}</span>
        <span>Work rights: {visa.work_rights}</span>
        {visa.interview_required && <span>Interview required</span>}
      </div>
    </RevealSection>
  );
}

function StudentExperiencesSection({
  testimonials,
  sentiment,
}: {
  testimonials: string[];
  sentiment?: string;
}) {
  if (!testimonials || testimonials.length === 0) {
    return (
      <RevealSection className="space-y-5">
        <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
          Student Experiences
        </h2>
        <p className="text-sm font-body text-forest-300 dark:text-sand-400">
          No student reviews available yet.
        </p>
      </RevealSection>
    );
  }

  // Derive simple sentiment counts from testimonial keywords
  let positive = 0;
  let neutral = 0;
  let negative = 0;
  const pros: string[] = [];
  const cons: string[] = [];

  testimonials.forEach((t) => {
    const lower = t.toLowerCase();
    const posWords = ["amazing", "great", "love", "excellent", "wonderful", "best", "recommend", "fantastic", "beautiful", "friendly"];
    const negWords = ["difficult", "expensive", "hard", "bad", "poor", "worst", "avoid", "dangerous", "unfriendly"];
    const posCount = posWords.filter((w) => lower.includes(w)).length;
    const negCount = negWords.filter((w) => lower.includes(w)).length;

    if (posCount > negCount) {
      positive++;
      if (pros.length < 4) pros.push(t.slice(0, 80));
    } else if (negCount > posCount) {
      negative++;
      if (cons.length < 4) cons.push(t.slice(0, 80));
    } else {
      neutral++;
    }
  });

  const total = positive + neutral + negative || 1;

  return (
    <RevealSection className="space-y-5">
      <div className="flex items-center gap-3">
        <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
          Student Experiences
        </h2>
        {sentiment && (
          <span className="text-2xl" title={sentiment}>
            {sentimentEmoji(sentiment)}
          </span>
        )}
      </div>

      {/* Sentiment bar */}
      <div className="space-y-2">
        <div className="flex gap-1 h-3 rounded-full overflow-hidden">
          <div
            className="bg-sage-400 rounded-l-full transition-all"
            style={{ width: `${(positive / total) * 100}%` }}
          />
          <div
            className="bg-sand-300 transition-all"
            style={{ width: `${(neutral / total) * 100}%` }}
          />
          <div
            className="bg-terracotta-400 rounded-r-full transition-all"
            style={{ width: `${(negative / total) * 100}%` }}
          />
        </div>
        <div className="flex gap-4 text-xs font-body text-forest-400 dark:text-sand-300">
          <span className="flex items-center gap-1">
            <ThumbsUp size={12} className="text-sage-400" /> {positive} positive
          </span>
          <span className="flex items-center gap-1">
            <Minus size={12} className="text-sand-400" /> {neutral} neutral
          </span>
          <span className="flex items-center gap-1">
            <ThumbsDown size={12} className="text-terracotta-400" /> {negative} negative
          </span>
        </div>
      </div>

      {/* Pros & Cons */}
      {(pros.length > 0 || cons.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {pros.length > 0 && (
            <div className="rounded-xl bg-sage-50 dark:bg-sage-500/10 p-4 space-y-2">
              <h4 className="text-sm font-body font-semibold text-sage-500 flex items-center gap-1.5">
                <ThumbsUp size={14} /> Pros
              </h4>
              <ul className="space-y-1">
                {pros.map((p, i) => (
                  <li key={i} className="text-xs font-body text-forest-400 dark:text-sand-300">
                    + {p}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {cons.length > 0 && (
            <div className="rounded-xl bg-terracotta-50 dark:bg-terracotta-600/10 p-4 space-y-2">
              <h4 className="text-sm font-body font-semibold text-terracotta-500 flex items-center gap-1.5">
                <ThumbsDown size={14} /> Cons
              </h4>
              <ul className="space-y-1">
                {cons.map((c, i) => (
                  <li key={i} className="text-xs font-body text-forest-400 dark:text-sand-300">
                    - {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Quotes */}
      <div className="grid gap-3">
        {testimonials.slice(0, 5).map((quote, i) => (
          <motion.blockquote
            key={i}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className="border-l-3 border-terracotta-300 pl-4 py-2 text-sm font-body italic text-forest-400 dark:text-sand-300"
            style={{ borderLeftWidth: 3 }}
          >
            &ldquo;{quote}&rdquo;
          </motion.blockquote>
        ))}
      </div>
    </RevealSection>
  );
}

function CityGuideAudioSection({ slug, city }: { slug: string; city: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [guideResult, setGuideResult] = useState<CityGuideResult | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState("default");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const voiceOptions = [
    { id: "default", label: "Default Voice" },
    { id: "alloy", label: "Alloy" },
    { id: "echo", label: "Echo" },
    { id: "fable", label: "Fable" },
    { id: "onyx", label: "Onyx" },
    { id: "nova", label: "Nova" },
    { id: "shimmer", label: "Shimmer" },
  ];

  const loadGuide = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const voiceId = selectedVoice === "default" ? undefined : selectedVoice;
      const result = await generateCityGuide(slug, voiceId);
      setGuideResult(result);

      const audioUrl = getCityGuideAudioUrl(slug, voiceId);
      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        audioRef.current.load();
      }
    } catch (e) {
      setError("Failed to generate city guide audio.");
    } finally {
      setLoading(false);
    }
  }, [slug, selectedVoice]);

  useEffect(() => {
    loadGuide();
  }, [loadGuide]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (audio.duration) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    };
    const onLoadedMetadata = () => setDuration(audio.duration);
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
    setPlaying(!playing);
  };

  const seekTo = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    audio.currentTime = pct * audio.duration;
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  // Waveform bars
  const barCount = 40;
  const bars = Array.from({ length: barCount }, (_, i) => {
    const base = 20 + Math.sin(i * 0.7) * 30 + Math.cos(i * 1.3) * 20;
    return Math.max(10, Math.min(100, base));
  });

  return (
    <RevealSection className="space-y-5">
      <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream flex items-center gap-2">
        <Volume2 size={24} className="text-ocean-400" />
        City Guide Audio
      </h2>

      <audio ref={audioRef} preload="metadata" />

      <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-5 bg-white dark:bg-charcoal-200 space-y-4">
        {/* Voice selector */}
        <div className="flex items-center gap-3">
          <label className="text-sm font-body text-forest-400 dark:text-sand-300">
            Voice:
          </label>
          <select
            value={selectedVoice}
            onChange={(e) => setSelectedVoice(e.target.value)}
            className="px-3 py-1.5 rounded-lg text-sm font-body bg-sand-50 dark:bg-charcoal-300 border border-sand-200 dark:border-charcoal-50 text-forest-500 dark:text-cream focus:outline-none focus:ring-2 focus:ring-ocean-300"
          >
            {voiceOptions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          {loading && <Loader2 size={16} className="animate-spin text-ocean-400" />}
        </div>

        {error ? (
          <div className="flex items-center gap-2 text-sm font-body text-terracotta-400">
            <AlertCircle size={16} />
            {error}
          </div>
        ) : (
          <>
            {/* Waveform */}
            <div className="flex items-end gap-[2px] h-16 px-1">
              {bars.map((height, i) => {
                const barProgress = (i / barCount) * 100;
                const isActive = barProgress <= progress;
                return (
                  <div
                    key={i}
                    className={`flex-1 rounded-sm transition-all duration-150 ${
                      isActive
                        ? "bg-ocean-400"
                        : "bg-sand-200 dark:bg-charcoal-100"
                    }`}
                    style={{
                      height: `${height}%`,
                      animationName: playing ? "pulse-soft" : "none",
                      animationDuration: `${0.8 + (i % 5) * 0.2}s`,
                      animationTimingFunction: "ease-in-out",
                      animationIterationCount: "infinite",
                      animationDelay: `${(i % 7) * 0.1}s`,
                    }}
                  />
                );
              })}
            </div>

            {/* Controls */}
            <div className="flex items-center gap-3">
              <button
                onClick={togglePlay}
                disabled={loading}
                className="w-10 h-10 rounded-full bg-terracotta-400 hover:bg-terracotta-500 text-white flex items-center justify-center transition-colors disabled:opacity-50"
              >
                {playing ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
              </button>

              {/* Progress bar */}
              <div className="flex-1 space-y-1">
                <div
                  className="h-2 rounded-full bg-sand-100 dark:bg-charcoal-100 cursor-pointer relative"
                  onClick={seekTo}
                >
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-ocean-300 to-terracotta-400"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-forest-300 dark:text-sand-400">
                  <span>{formatTime(currentTime)}</span>
                  <span>{duration ? formatTime(duration) : "--:--"}</span>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Transcript toggle */}
        {guideResult?.script && (
          <div>
            <button
              onClick={() => setShowTranscript(!showTranscript)}
              className="flex items-center gap-1.5 text-sm font-body font-semibold text-ocean-400 hover:text-ocean-300 transition-colors"
            >
              <FileText size={14} />
              {showTranscript ? "Hide" : "Show"} Transcript
              {showTranscript ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showTranscript && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mt-3 p-4 rounded-lg bg-sand-50 dark:bg-charcoal-300 text-sm font-body text-forest-400 dark:text-sand-300 leading-relaxed max-h-60 overflow-y-auto"
              >
                {guideResult.script}
              </motion.div>
            )}
          </div>
        )}
      </div>
    </RevealSection>
  );
}

function SimilarDestinationsSection({
  currentSlug,
  country,
  city,
}: {
  currentSlug: string;
  country: string;
  city: string;
}) {
  const [similar, setSimilar] = useState<Destination[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getDestinations({ limit: 20 })
      .then((all) => {
        if (!cancelled) {
          const filtered = all
            .filter((d) => d.slug !== currentSlug)
            .sort((a, b) => {
              // Prefer same country, then alphabetical
              const aMatch = a.country === country ? 0 : 1;
              const bMatch = b.country === country ? 0 : 1;
              return aMatch - bMatch;
            })
            .slice(0, 4);
          setSimilar(filtered);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [currentSlug, country]);

  return (
    <RevealSection className="space-y-5">
      <h2 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
        Students who considered {city} also looked at...
      </h2>
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      ) : similar.length === 0 ? (
        <p className="text-sm font-body text-forest-300 dark:text-sand-400">
          No similar destinations found.
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {similar.map((dest, i) => (
            <motion.a
              key={dest.slug}
              href={`/destination/${dest.slug}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.08 }}
              className="group rounded-xl border border-sand-200 dark:border-charcoal-50 p-4 bg-white dark:bg-charcoal-200 hover:shadow-md hover:border-ocean-200 dark:hover:border-ocean-500/30 transition-all"
            >
              <p className="text-2xl mb-2">{countryFlag(dest.country)}</p>
              <h3 className="font-display font-semibold text-forest-500 dark:text-cream group-hover:text-terracotta-400 transition-colors">
                {dest.city}
              </h3>
              <p className="text-xs font-body text-forest-300 dark:text-sand-400">
                {dest.country}
              </p>
              {dest.avg_student_rating && (
                <div className="flex items-center gap-1 mt-2 text-xs font-mono text-forest-400 dark:text-sand-300">
                  <Star size={12} className="text-terracotta-300 fill-terracotta-300" />
                  {dest.avg_student_rating.toFixed(1)}
                </div>
              )}
              <div className="flex items-center gap-1 mt-1.5 text-xs font-body text-ocean-400 opacity-0 group-hover:opacity-100 transition-opacity">
                Explore <ArrowRight size={12} />
              </div>
            </motion.a>
          ))}
        </div>
      )}
    </RevealSection>
  );
}

// ---------------------------------------------------------------------------
// Main page component
// ---------------------------------------------------------------------------

export default function DestinationPage() {
  const params = useParams();
  const slug = typeof params.slug === "string" ? params.slug : "";

  const [destination, setDestination] = useState<Destination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Collect testimonials from programs for the experiences section
  const [allTestimonials, setAllTestimonials] = useState<string[]>([]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;

    setLoading(true);
    setError(false);

    getDestination(slug)
      .then((data) => {
        if (!cancelled) setDestination(data);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [slug]);

  // Fetch testimonials from programs
  useEffect(() => {
    if (!destination) return;
    let cancelled = false;

    getPrograms({ country: destination.country, limit: 20 })
      .then((res) => {
        if (!cancelled) {
          const testimonials = res.items
            .filter(
              (p) => p.city.toLowerCase() === destination.city.toLowerCase()
            )
            .flatMap((p) => p.student_testimonials);
          // If no city-specific testimonials, use any from the country
          if (testimonials.length === 0) {
            const countryTestimonials = res.items.flatMap(
              (p) => p.student_testimonials
            );
            setAllTestimonials(countryTestimonials.slice(0, 10));
          } else {
            setAllTestimonials(testimonials.slice(0, 10));
          }
        }
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, [destination]);

  // --- Error state ---
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <AlertCircle size={48} className="text-terracotta-400" />
        <h1 className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
          Destination Not Found
        </h1>
        <p className="text-sm font-body text-forest-300 dark:text-sand-400 text-center max-w-sm">
          We couldn&apos;t find information for this destination. It may not exist or there
          was a network error.
        </p>
        <a
          href="/explore"
          className="px-5 py-2.5 rounded-full bg-terracotta-400 text-white font-body font-semibold text-sm hover:bg-terracotta-500 transition-colors"
        >
          Explore Destinations
        </a>
      </div>
    );
  }

  // --- Loading state ---
  if (loading || !destination) {
    return (
      <div className="space-y-8">
        <HeroSkeleton />
        <StatsSkeleton />
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  // Derived data
  const cost = destination.cost_profile;
  const visa = destination.visa_requirements;
  const visaBadge = visa ? visaDifficultyBadge(visa.visa_type) : null;
  const monthlyCost = cost?.total_monthly_moderate;
  const safetyScore = destination.avg_student_rating
    ? Math.round(destination.avg_student_rating * 20)
    : null;

  return (
    <div className="space-y-10 pb-16">
      {/* ================================================================ */}
      {/* HERO SECTION                                                     */}
      {/* ================================================================ */}
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="relative w-full rounded-2xl overflow-hidden bg-gradient-to-br from-forest-400 via-ocean-500 to-forest-500 p-8 md:p-14"
      >
        {/* Subtle grain overlay */}
        <div className="absolute inset-0 bg-paper-grain opacity-[0.04] pointer-events-none" />

        <div className="relative z-10">
          <p className="text-3xl mb-2">{countryFlag(destination.country)}</p>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-white mb-1">
            {destination.city}
          </h1>
          <p className="font-body text-lg text-white/70 mb-6">
            {destination.country}
          </p>

          {/* Key stat badges */}
          <div className="flex flex-wrap gap-2">
            {monthlyCost && (
              <span className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-sm font-mono text-white">
                {formatCurrency(monthlyCost)}/mo
              </span>
            )}
            {destination.programs_count != null && (
              <span className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-sm font-mono text-white">
                {destination.programs_count} programs
              </span>
            )}
            {destination.avg_student_rating != null && (
              <span className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-sm font-mono text-white flex items-center gap-1">
                <Star size={14} className="fill-white" />
                {destination.avg_student_rating.toFixed(1)}
              </span>
            )}
            {visaBadge && (
              <span className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-sm font-mono text-white">
                {visaBadge.label} Visa
              </span>
            )}
          </div>
        </div>
      </motion.section>

      {/* ================================================================ */}
      {/* QUICK STATS ROW                                                  */}
      {/* ================================================================ */}
      <RevealSection>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Monthly Cost */}
          <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-4 bg-white dark:bg-charcoal-200 flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-terracotta-50 dark:bg-terracotta-600/20 flex items-center justify-center">
              <DollarSign size={20} className="text-terracotta-400" />
            </div>
            <div>
              <p className="text-xs font-body text-forest-300 dark:text-sand-400">
                Monthly Cost
              </p>
              <p className="font-mono font-bold text-forest-500 dark:text-cream">
                {monthlyCost ? formatCurrency(monthlyCost) : "N/A"}
              </p>
            </div>
          </div>

          {/* Visa Type */}
          <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-4 bg-white dark:bg-charcoal-200 flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-ocean-50 dark:bg-ocean-600/20 flex items-center justify-center">
              <Globe size={20} className="text-ocean-400" />
            </div>
            <div>
              <p className="text-xs font-body text-forest-300 dark:text-sand-400">
                Visa Type
              </p>
              <p className="font-mono font-bold text-forest-500 dark:text-cream text-sm">
                {visa?.visa_type || "N/A"}
              </p>
            </div>
          </div>

          {/* Language */}
          <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-4 bg-white dark:bg-charcoal-200 flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-sage-50 dark:bg-sage-500/20 flex items-center justify-center">
              <Languages size={20} className="text-sage-400" />
            </div>
            <div>
              <p className="text-xs font-body text-forest-300 dark:text-sand-400">
                Language
              </p>
              <p className="font-mono font-bold text-forest-500 dark:text-cream text-sm">
                {cost?.currency
                  ? destination.country
                  : destination.country}
              </p>
            </div>
          </div>

          {/* Safety / Rating */}
          <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 p-4 bg-white dark:bg-charcoal-200 flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 dark:bg-forest-600/20 flex items-center justify-center">
              <Shield size={20} className="text-forest-300" />
            </div>
            <div>
              <p className="text-xs font-body text-forest-300 dark:text-sand-400">
                Safety Score
              </p>
              <p className="font-mono font-bold text-forest-500 dark:text-cream">
                {safetyScore != null ? `${safetyScore}/100` : "N/A"}
              </p>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* ================================================================ */}
      {/* COST OF LIVING                                                   */}
      {/* ================================================================ */}
      <CostOfLivingSection slug={slug} />

      {/* ================================================================ */}
      {/* PROGRAMS                                                         */}
      {/* ================================================================ */}
      <ProgramsSection city={destination.city} country={destination.country} />

      {/* ================================================================ */}
      {/* VISA CHECKLIST                                                   */}
      {/* ================================================================ */}
      <VisaChecklistSection visa={visa} />

      {/* ================================================================ */}
      {/* STUDENT EXPERIENCES                                              */}
      {/* ================================================================ */}
      <StudentExperiencesSection
        testimonials={allTestimonials}
        sentiment={destination.review_sentiment}
      />

      {/* ================================================================ */}
      {/* CITY GUIDE AUDIO                                                 */}
      {/* ================================================================ */}
      <CityGuideAudioSection slug={slug} city={destination.city} />

      {/* ================================================================ */}
      {/* SIMILAR DESTINATIONS                                             */}
      {/* ================================================================ */}
      <SimilarDestinationsSection
        currentSlug={slug}
        country={destination.country}
        city={destination.city}
      />
    </div>
  );
}
