"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  User,
  Heart,
  Wallet,
  Rocket,
  ChevronRight,
  ChevronLeft,
  Plus,
  Minus,
  Globe,
  Thermometer,
  Building2,
  MapPin,
  GraduationCap,
  BookOpen,
  Languages,
  CalendarDays,
  Loader2,
  Check,
  Sparkles,
} from "lucide-react";
import { saveUserProfile } from "@/lib/api";
import { getStoredUserId } from "@/lib/utils";
import type { UserProfile, LanguageProficiency } from "@/lib/types";

/* ------------------------------------------------------------------ */
/*  Constants                                                         */
/* ------------------------------------------------------------------ */

const STEPS = [
  { label: "You", icon: User },
  { label: "Dreams", icon: Heart },
  { label: "Practical", icon: Wallet },
  { label: "Go", icon: Rocket },
] as const;

const REGIONS = [
  "Western Europe",
  "Eastern Europe",
  "Scandinavia",
  "East Asia",
  "Southeast Asia",
  "South Asia",
  "Oceania",
  "Latin America",
  "Middle East",
  "Sub-Saharan Africa",
  "North America",
  "Caribbean",
];

const INTERESTS = [
  "Nightlife",
  "Nature",
  "Culture",
  "Food",
  "Sports",
  "Arts",
  "Tech",
];

const CITY_SIZES = ["Small town", "Medium city", "Large metropolis", "No preference"];

const GPA_RANGES = [
  "3.8 - 4.0",
  "3.5 - 3.79",
  "3.0 - 3.49",
  "2.5 - 2.99",
  "Below 2.5",
  "N/A (no GPA system)",
];

const YEARS = [1, 2, 3, 4, 5];

const DURATIONS = [
  "Summer (6-8 weeks)",
  "One semester",
  "Two semesters (full year)",
  "Short-term (2-4 weeks)",
];

const SEMESTERS = [
  "Fall 2026",
  "Spring 2027",
  "Summer 2027",
  "Fall 2027",
  "Spring 2028",
];

const LANGUAGE_OPTIONS = [
  "English",
  "Spanish",
  "French",
  "German",
  "Mandarin",
  "Japanese",
  "Korean",
  "Portuguese",
  "Italian",
  "Arabic",
  "Dutch",
  "Swedish",
  "Hindi",
  "Russian",
];

const PROFICIENCY_LEVELS: LanguageProficiency["level"][] = [
  "beginner",
  "intermediate",
  "advanced",
  "native",
];

const CLIMATE_LABELS = ["Arctic", "Cool", "Temperate", "Warm", "Tropical"];

/* ------------------------------------------------------------------ */
/*  Form state type                                                   */
/* ------------------------------------------------------------------ */

interface FormState {
  name: string;
  university: string;
  major: string;
  gpa_range: string;
  year_of_study: number;
  preferred_regions: string[];
  climate: number; // 0-4 mapped to labels
  city_size: string;
  interests: string[];
  budget: number;
  languages: LanguageProficiency[];
  nationality: string;
  duration: string;
  target_semester: string;
}

const initialForm: FormState = {
  name: "",
  university: "",
  major: "",
  gpa_range: "",
  year_of_study: 3,
  preferred_regions: [],
  climate: 2,
  city_size: "",
  interests: [],
  budget: 1500,
  languages: [{ language: "English", level: "native" }],
  nationality: "",
  duration: "",
  target_semester: "",
};

/* ------------------------------------------------------------------ */
/*  Animated world-map SVG                                            */
/* ------------------------------------------------------------------ */

function WorldMap() {
  return (
    <svg
      viewBox="0 0 1000 500"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full"
      aria-hidden="true"
    >
      {/* Dotted grid lines for latitude */}
      {[100, 150, 200, 250, 300, 350, 400].map((y) => (
        <line
          key={`lat-${y}`}
          x1="50"
          y1={y}
          x2="950"
          y2={y}
          stroke="currentColor"
          strokeWidth="0.5"
          strokeDasharray="2 6"
          className="text-sand-400/40"
        />
      ))}
      {/* Dotted grid lines for longitude */}
      {[150, 250, 350, 450, 550, 650, 750, 850].map((x) => (
        <line
          key={`lng-${x}`}
          x1={x}
          y1="60"
          x2={x}
          y2="440"
          stroke="currentColor"
          strokeWidth="0.5"
          strokeDasharray="2 6"
          className="text-sand-400/40"
        />
      ))}

      {/* Simplified continent outlines as dotted paths */}
      {/* North America */}
      <path
        d="M150,120 Q200,100 250,130 Q280,150 270,190 Q250,220 230,250 Q200,270 180,250 Q160,220 140,200 Q130,170 150,120Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        fill="none"
        className="text-ocean-300/50"
      />
      {/* South America */}
      <path
        d="M230,280 Q260,270 280,290 Q300,330 290,370 Q270,400 250,410 Q230,400 220,370 Q210,340 220,310 Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        fill="none"
        className="text-sage-300/50"
      />
      {/* Europe */}
      <path
        d="M440,110 Q470,100 500,110 Q520,130 510,160 Q500,180 480,190 Q460,180 450,160 Q440,140 440,110Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        fill="none"
        className="text-terracotta-300/50"
      />
      {/* Africa */}
      <path
        d="M460,200 Q490,190 520,210 Q540,250 530,300 Q520,350 500,380 Q480,390 460,370 Q440,330 440,280 Q450,240 460,200Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        fill="none"
        className="text-terracotta-200/50"
      />
      {/* Asia */}
      <path
        d="M560,100 Q620,80 700,100 Q760,120 800,150 Q820,190 790,230 Q750,250 700,240 Q650,230 610,200 Q580,170 560,140 Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        fill="none"
        className="text-ocean-200/50"
      />
      {/* Australia */}
      <path
        d="M770,320 Q810,310 840,330 Q860,350 850,380 Q830,400 800,400 Q770,390 760,360 Q760,340 770,320Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        fill="none"
        className="text-sage-400/50"
      />

      {/* Animated flight paths */}
      <g className="text-terracotta-300">
        {/* US to Europe */}
        <path
          d="M220,180 Q350,100 470,150"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 4"
          fill="none"
          opacity="0.6"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="40"
            to="0"
            dur="4s"
            repeatCount="indefinite"
          />
        </path>
        {/* US to Asia */}
        <path
          d="M200,170 Q400,60 700,140"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 4"
          fill="none"
          opacity="0.4"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="60"
            to="0"
            dur="6s"
            repeatCount="indefinite"
          />
        </path>
        {/* Europe to Asia */}
        <path
          d="M500,150 Q600,120 720,160"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 4"
          fill="none"
          opacity="0.5"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="30"
            to="0"
            dur="3.5s"
            repeatCount="indefinite"
          />
        </path>
        {/* US to South America */}
        <path
          d="M210,210 Q230,250 250,300"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 4"
          fill="none"
          opacity="0.5"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="24"
            to="0"
            dur="3s"
            repeatCount="indefinite"
          />
        </path>
        {/* Europe to Australia */}
        <path
          d="M490,170 Q650,300 790,340"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 4"
          fill="none"
          opacity="0.35"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="48"
            to="0"
            dur="5s"
            repeatCount="indefinite"
          />
        </path>
      </g>

      {/* City dots */}
      {[
        { x: 200, y: 175, label: "New York" },
        { x: 470, y: 150, label: "London" },
        { x: 490, y: 160, label: "Paris" },
        { x: 510, y: 145, label: "Berlin" },
        { x: 720, y: 155, label: "Tokyo" },
        { x: 700, y: 175, label: "Shanghai" },
        { x: 770, y: 340, label: "Sydney" },
        { x: 260, y: 310, label: "Sao Paulo" },
        { x: 480, y: 250, label: "Cairo" },
        { x: 490, y: 130, label: "Stockholm" },
        { x: 160, y: 195, label: "Mexico City" },
        { x: 730, y: 240, label: "Singapore" },
      ].map((city) => (
        <g key={city.label}>
          <circle cx={city.x} cy={city.y} r="3" fill="currentColor" className="text-terracotta-400" />
          <circle cx={city.x} cy={city.y} r="6" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-terracotta-300" opacity="0.5">
            <animate
              attributeName="r"
              from="4"
              to="10"
              dur="3s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              from="0.6"
              to="0"
              dur="3s"
              repeatCount="indefinite"
            />
          </circle>
        </g>
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Reusable chip components                                          */
/* ------------------------------------------------------------------ */

function ToggleChip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-body transition-all duration-200 border ${
        selected
          ? "bg-terracotta-400 text-white border-terracotta-400 shadow-sm"
          : "bg-white dark:bg-charcoal-100 text-forest-400 dark:text-sand-300 border-sand-300 dark:border-charcoal-50 hover:border-terracotta-300 hover:text-terracotta-400"
      }`}
    >
      {label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Step illustrations (small decorative SVGs)                        */
/* ------------------------------------------------------------------ */

function StepIllustration({ step }: { step: number }) {
  const classes = "w-24 h-24 md:w-32 md:h-32 mx-auto mb-4 text-terracotta-200/60";
  switch (step) {
    case 0:
      return (
        <svg viewBox="0 0 100 100" fill="none" className={classes} aria-hidden="true">
          <circle cx="50" cy="35" r="18" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
          <path d="M25,80 Q25,55 50,55 Q75,55 75,80" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" fill="none" />
          <circle cx="50" cy="35" r="5" fill="currentColor" opacity="0.3" />
        </svg>
      );
    case 1:
      return (
        <svg viewBox="0 0 100 100" fill="none" className={classes} aria-hidden="true">
          <circle cx="50" cy="50" r="35" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
          <path d="M30,50 Q40,25 50,30 Q60,25 70,50 Q60,75 50,70 Q40,75 30,50Z" stroke="currentColor" strokeWidth="2" fill="none" strokeDasharray="3 3" />
          <circle cx="50" cy="50" r="4" fill="currentColor" opacity="0.4" />
          <line x1="50" y1="15" x2="50" y2="25" stroke="currentColor" strokeWidth="1.5" />
          <line x1="85" y1="50" x2="75" y2="50" stroke="currentColor" strokeWidth="1.5" />
          <line x1="50" y1="85" x2="50" y2="75" stroke="currentColor" strokeWidth="1.5" />
          <line x1="15" y1="50" x2="25" y2="50" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 100 100" fill="none" className={classes} aria-hidden="true">
          <rect x="20" y="25" width="60" height="50" rx="5" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
          <line x1="20" y1="40" x2="80" y2="40" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 3" />
          <circle cx="35" cy="55" r="6" stroke="currentColor" strokeWidth="1.5" fill="none" />
          <rect x="50" y="50" width="20" height="3" rx="1.5" fill="currentColor" opacity="0.3" />
          <rect x="50" y="58" width="14" height="3" rx="1.5" fill="currentColor" opacity="0.2" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 100 100" fill="none" className={classes} aria-hidden="true">
          <path d="M50,15 L55,35 L75,35 L58,48 L64,68 L50,55 L36,68 L42,48 L25,35 L45,35Z" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" fill="none" />
          <circle cx="50" cy="45" r="8" fill="currentColor" opacity="0.15" />
          <path d="M35,80 Q50,72 65,80" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 3" fill="none" />
        </svg>
      );
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Slide animation variants                                          */
/* ------------------------------------------------------------------ */

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -300 : 300,
    opacity: 0,
  }),
};

/* ------------------------------------------------------------------ */
/*  Main page component                                               */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [form, setForm] = useState<FormState>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  /* ---- form helpers ---- */

  const updateField = useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const toggleArrayItem = useCallback(
    (key: "preferred_regions" | "interests", item: string) => {
      setForm((prev) => {
        const arr = prev[key];
        return {
          ...prev,
          [key]: arr.includes(item)
            ? arr.filter((v) => v !== item)
            : [...arr, item],
        };
      });
    },
    []
  );

  const addLanguage = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      languages: [...prev.languages, { language: "", level: "beginner" }],
    }));
  }, []);

  const removeLanguage = useCallback((index: number) => {
    setForm((prev) => ({
      ...prev,
      languages: prev.languages.filter((_, i) => i !== index),
    }));
  }, []);

  const updateLanguage = useCallback(
    (index: number, field: keyof LanguageProficiency, value: string) => {
      setForm((prev) => ({
        ...prev,
        languages: prev.languages.map((l, i) =>
          i === index ? { ...l, [field]: value } : l
        ),
      }));
    },
    []
  );

  /* ---- navigation ---- */

  const canAdvance = (): boolean => {
    switch (step) {
      case 0:
        return !!(form.name && form.university && form.major && form.gpa_range && form.year_of_study);
      case 1:
        return form.preferred_regions.length > 0 && !!form.city_size && form.interests.length > 0;
      case 2:
        return !!(
          form.budget &&
          form.nationality &&
          form.duration &&
          form.target_semester &&
          form.languages.length > 0 &&
          form.languages.every((l) => l.language)
        );
      default:
        return true;
    }
  };

  const goNext = () => {
    if (step < 3 && canAdvance()) {
      setDirection(1);
      setStep((s) => s + 1);
    }
  };

  const goPrev = () => {
    if (step > 0) {
      setDirection(-1);
      setStep((s) => s - 1);
    }
  };

  /* ---- submit ---- */

  const handleSubmit = async () => {
    setSubmitting(true);
    setError("");
    try {
      const userId = getStoredUserId();
      const profile: Partial<UserProfile> = {
        user_id: userId,
        name: form.name,
        university: form.university,
        major: form.major,
        gpa_range: form.gpa_range,
        year_of_study: form.year_of_study,
        preferred_regions: form.preferred_regions,
        preferred_climate: CLIMATE_LABELS[form.climate],
        city_size_preference: form.city_size,
        interests: form.interests,
        budget_monthly: form.budget,
        languages: form.languages,
        nationality: form.nationality,
        preferred_duration: form.duration,
        target_semester: form.target_semester,
      };
      await saveUserProfile(profile);
      router.push("/recommend");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  /* ---- climate label helper ---- */
  const climateLabel = CLIMATE_LABELS[form.climate];

  /* ================================================================ */
  /*  Render                                                          */
  /* ================================================================ */

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col">
      {/* ---- Hero Section ---- */}
      <section className="relative overflow-hidden py-10 md:py-16 lg:py-20 px-4">
        {/* Animated map background */}
        <div className="absolute inset-0 opacity-30 dark:opacity-20 pointer-events-none select-none">
          <WorldMap />
        </div>

        <div className="relative z-10 text-center max-w-3xl mx-auto">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-forest-500 dark:text-cream leading-tight"
          >
            Where will your next
            <br />
            <span className="text-terracotta-400 italic">chapter</span> begin?
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
            className="mt-4 md:mt-6 font-body text-lg md:text-xl text-forest-300 dark:text-sand-300 max-w-xl mx-auto leading-relaxed"
          >
            Tell us about yourself and we will find study-abroad destinations
            tailored to your dreams, budget, and lifestyle.
          </motion.p>
        </div>
      </section>

      {/* ---- Progress indicator ---- */}
      <div className="max-w-2xl mx-auto w-full px-4 mb-6">
        <div className="flex items-center justify-between">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const isActive = i === step;
            const isDone = i < step;
            return (
              <div key={s.label} className="flex flex-col items-center flex-1">
                <button
                  type="button"
                  onClick={() => {
                    if (i < step) {
                      setDirection(-1);
                      setStep(i);
                    }
                  }}
                  disabled={i > step}
                  className={`relative flex items-center justify-center w-10 h-10 md:w-12 md:h-12 rounded-full border-2 transition-all duration-300 ${
                    isActive
                      ? "border-terracotta-400 bg-terracotta-400 text-white scale-110 shadow-md"
                      : isDone
                      ? "border-sage-400 bg-sage-400 text-white cursor-pointer"
                      : "border-sand-300 dark:border-charcoal-50 bg-white dark:bg-charcoal-100 text-sand-400 dark:text-charcoal-50"
                  }`}
                  aria-label={`Step ${i + 1}: ${s.label}`}
                >
                  {isDone ? <Check size={18} /> : <Icon size={18} />}
                </button>
                <span
                  className={`mt-1.5 text-xs font-body transition-colors duration-300 ${
                    isActive
                      ? "text-terracotta-400 font-semibold"
                      : isDone
                      ? "text-sage-400"
                      : "text-sand-400 dark:text-charcoal-50"
                  }`}
                >
                  {s.label}
                </span>
                {/* Connector line */}
                {i < STEPS.length - 1 && (
                  <div
                    className={`absolute top-5 md:top-6 left-1/2 w-full h-0.5 -z-10 transition-colors duration-300 ${
                      i < step ? "bg-sage-400" : "bg-sand-300 dark:bg-charcoal-50"
                    }`}
                    style={{ transform: "translateX(50%)" }}
                  />
                )}
              </div>
            );
          })}
        </div>
        {/* Progress bar */}
        <div className="mt-4 h-1 rounded-full bg-sand-200 dark:bg-charcoal-100 overflow-hidden">
          <motion.div
            className="h-full bg-terracotta-400 rounded-full"
            initial={false}
            animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          />
        </div>
      </div>

      {/* ---- Step Content ---- */}
      <div className="flex-1 max-w-2xl mx-auto w-full px-4 pb-8">
        <div className="postcard-card p-6 md:p-8 min-h-[420px] relative overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.35, ease: "easeInOut" }}
            >
              {/* Step 0: You */}
              {step === 0 && (
                <div>
                  <StepIllustration step={0} />
                  <h2 className="font-display text-2xl md:text-3xl font-semibold text-center text-forest-500 dark:text-cream mb-1">
                    Let&apos;s start with you
                  </h2>
                  <p className="text-center text-sm font-body text-forest-300 dark:text-sand-400 mb-6">
                    The basics help us find your perfect match.
                  </p>

                  <div className="space-y-4">
                    {/* Name */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1">
                        <User size={15} /> Full name
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="Jane Doe"
                        value={form.name}
                        onChange={(e) => updateField("name", e.target.value)}
                      />
                    </div>

                    {/* University */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1">
                        <GraduationCap size={15} /> University
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="University of California, Berkeley"
                        value={form.university}
                        onChange={(e) => updateField("university", e.target.value)}
                      />
                    </div>

                    {/* Major */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1">
                        <BookOpen size={15} /> Major
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="Computer Science"
                        value={form.major}
                        onChange={(e) => updateField("major", e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* GPA Range */}
                      <div>
                        <label className="text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1 block">
                          GPA range
                        </label>
                        <select
                          className="input-field"
                          value={form.gpa_range}
                          onChange={(e) => updateField("gpa_range", e.target.value)}
                        >
                          <option value="" disabled>
                            Select range
                          </option>
                          {GPA_RANGES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Year */}
                      <div>
                        <label className="text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1 block">
                          Year of study
                        </label>
                        <select
                          className="input-field"
                          value={form.year_of_study}
                          onChange={(e) =>
                            updateField("year_of_study", parseInt(e.target.value, 10))
                          }
                        >
                          {YEARS.map((y) => (
                            <option key={y} value={y}>
                              Year {y}
                              {y === 5 ? "+" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 1: Dreams */}
              {step === 1 && (
                <div>
                  <StepIllustration step={1} />
                  <h2 className="font-display text-2xl md:text-3xl font-semibold text-center text-forest-500 dark:text-cream mb-1">
                    Dream a little
                  </h2>
                  <p className="text-center text-sm font-body text-forest-300 dark:text-sand-400 mb-6">
                    Where does your imagination take you?
                  </p>

                  <div className="space-y-5">
                    {/* Regions */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-2">
                        <Globe size={15} /> Preferred regions
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {REGIONS.map((r) => (
                          <ToggleChip
                            key={r}
                            label={r}
                            selected={form.preferred_regions.includes(r)}
                            onClick={() => toggleArrayItem("preferred_regions", r)}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Climate slider */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-2">
                        <Thermometer size={15} /> Climate preference:{" "}
                        <span className="text-terracotta-400 font-semibold">{climateLabel}</span>
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-body text-ocean-400 whitespace-nowrap">Cold</span>
                        <input
                          type="range"
                          min={0}
                          max={4}
                          step={1}
                          value={form.climate}
                          onChange={(e) => updateField("climate", parseInt(e.target.value, 10))}
                          className="flex-1 h-2 rounded-full appearance-none bg-gradient-to-r from-ocean-300 via-sand-300 to-terracotta-400 cursor-pointer
                            [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-terracotta-400 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer
                            [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-terracotta-400 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-pointer"
                        />
                        <span className="text-xs font-body text-terracotta-400 whitespace-nowrap">Hot</span>
                      </div>
                    </div>

                    {/* City size */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-2">
                        <Building2 size={15} /> City size
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {CITY_SIZES.map((c) => (
                          <ToggleChip
                            key={c}
                            label={c}
                            selected={form.city_size === c}
                            onClick={() => updateField("city_size", c)}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Interests */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-2">
                        <Sparkles size={15} /> Interests
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {INTERESTS.map((i) => (
                          <ToggleChip
                            key={i}
                            label={i}
                            selected={form.interests.includes(i)}
                            onClick={() => toggleArrayItem("interests", i)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Practical */}
              {step === 2 && (
                <div>
                  <StepIllustration step={2} />
                  <h2 className="font-display text-2xl md:text-3xl font-semibold text-center text-forest-500 dark:text-cream mb-1">
                    The practical bits
                  </h2>
                  <p className="text-center text-sm font-body text-forest-300 dark:text-sand-400 mb-6">
                    Budget, languages, and logistics.
                  </p>

                  <div className="space-y-5">
                    {/* Budget slider */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-2">
                        <Wallet size={15} /> Monthly budget:{" "}
                        <span className="text-terracotta-400 font-semibold">${form.budget.toLocaleString()}</span>
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-body text-forest-300 dark:text-sand-400">$500</span>
                        <input
                          type="range"
                          min={500}
                          max={3000}
                          step={100}
                          value={form.budget}
                          onChange={(e) => updateField("budget", parseInt(e.target.value, 10))}
                          className="flex-1 h-2 rounded-full appearance-none bg-gradient-to-r from-sage-300 to-terracotta-400 cursor-pointer
                            [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-terracotta-400 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer
                            [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-terracotta-400 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-pointer"
                        />
                        <span className="text-xs font-body text-forest-300 dark:text-sand-400">$3,000</span>
                      </div>
                    </div>

                    {/* Languages */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-2">
                        <Languages size={15} /> Languages
                      </label>
                      <div className="space-y-2">
                        {form.languages.map((lang, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <select
                              className="input-field flex-1"
                              value={lang.language}
                              onChange={(e) => updateLanguage(idx, "language", e.target.value)}
                            >
                              <option value="" disabled>
                                Language
                              </option>
                              {LANGUAGE_OPTIONS.map((l) => (
                                <option key={l} value={l}>
                                  {l}
                                </option>
                              ))}
                            </select>
                            <select
                              className="input-field w-36"
                              value={lang.level}
                              onChange={(e) => updateLanguage(idx, "level", e.target.value)}
                            >
                              {PROFICIENCY_LEVELS.map((p) => (
                                <option key={p} value={p}>
                                  {p.charAt(0).toUpperCase() + p.slice(1)}
                                </option>
                              ))}
                            </select>
                            {form.languages.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeLanguage(idx)}
                                className="btn-ghost p-2 text-terracotta-400 hover:text-terracotta-500"
                                aria-label="Remove language"
                              >
                                <Minus size={16} />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={addLanguage}
                          className="btn-ghost text-ocean-400 hover:text-ocean-500 text-sm gap-1"
                        >
                          <Plus size={14} /> Add language
                        </button>
                      </div>
                    </div>

                    {/* Nationality */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1">
                        <MapPin size={15} /> Nationality
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="United States"
                        value={form.nationality}
                        onChange={(e) => updateField("nationality", e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Duration */}
                      <div>
                        <label className="flex items-center gap-2 text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1">
                          <CalendarDays size={15} /> Duration
                        </label>
                        <select
                          className="input-field"
                          value={form.duration}
                          onChange={(e) => updateField("duration", e.target.value)}
                        >
                          <option value="" disabled>
                            Select
                          </option>
                          {DURATIONS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Target semester */}
                      <div>
                        <label className="text-sm font-body font-medium text-forest-400 dark:text-sand-300 mb-1 block">
                          Target semester
                        </label>
                        <select
                          className="input-field"
                          value={form.target_semester}
                          onChange={(e) => updateField("target_semester", e.target.value)}
                        >
                          <option value="" disabled>
                            Select
                          </option>
                          {SEMESTERS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Go — Review */}
              {step === 3 && (
                <div>
                  <StepIllustration step={3} />
                  <h2 className="font-display text-2xl md:text-3xl font-semibold text-center text-forest-500 dark:text-cream mb-1">
                    Ready for take-off?
                  </h2>
                  <p className="text-center text-sm font-body text-forest-300 dark:text-sand-400 mb-6">
                    Review your profile before we find your destinations.
                  </p>

                  <div className="space-y-4 text-sm font-body">
                    {/* About you */}
                    <div className="p-4 rounded-lg bg-sand-50 dark:bg-charcoal-200 border border-sand-200 dark:border-charcoal-50">
                      <h3 className="font-display text-base font-semibold text-forest-500 dark:text-cream mb-2 flex items-center gap-2">
                        <User size={15} className="text-terracotta-400" /> About you
                      </h3>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-forest-400 dark:text-sand-300">
                        <span className="text-sand-500 dark:text-sand-400">Name</span>
                        <span>{form.name || "---"}</span>
                        <span className="text-sand-500 dark:text-sand-400">University</span>
                        <span>{form.university || "---"}</span>
                        <span className="text-sand-500 dark:text-sand-400">Major</span>
                        <span>{form.major || "---"}</span>
                        <span className="text-sand-500 dark:text-sand-400">GPA</span>
                        <span>{form.gpa_range || "---"}</span>
                        <span className="text-sand-500 dark:text-sand-400">Year</span>
                        <span>{form.year_of_study}</span>
                      </div>
                    </div>

                    {/* Dreams */}
                    <div className="p-4 rounded-lg bg-sand-50 dark:bg-charcoal-200 border border-sand-200 dark:border-charcoal-50">
                      <h3 className="font-display text-base font-semibold text-forest-500 dark:text-cream mb-2 flex items-center gap-2">
                        <Heart size={15} className="text-terracotta-400" /> Your dreams
                      </h3>
                      <div className="space-y-1 text-forest-400 dark:text-sand-300">
                        <div>
                          <span className="text-sand-500 dark:text-sand-400">Regions: </span>
                          {form.preferred_regions.length > 0
                            ? form.preferred_regions.join(", ")
                            : "---"}
                        </div>
                        <div>
                          <span className="text-sand-500 dark:text-sand-400">Climate: </span>
                          {climateLabel}
                        </div>
                        <div>
                          <span className="text-sand-500 dark:text-sand-400">City size: </span>
                          {form.city_size || "---"}
                        </div>
                        <div>
                          <span className="text-sand-500 dark:text-sand-400">Interests: </span>
                          {form.interests.length > 0
                            ? form.interests.join(", ")
                            : "---"}
                        </div>
                      </div>
                    </div>

                    {/* Practical */}
                    <div className="p-4 rounded-lg bg-sand-50 dark:bg-charcoal-200 border border-sand-200 dark:border-charcoal-50">
                      <h3 className="font-display text-base font-semibold text-forest-500 dark:text-cream mb-2 flex items-center gap-2">
                        <Wallet size={15} className="text-terracotta-400" /> Practical details
                      </h3>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-forest-400 dark:text-sand-300">
                        <span className="text-sand-500 dark:text-sand-400">Budget</span>
                        <span>${form.budget.toLocaleString()}/mo</span>
                        <span className="text-sand-500 dark:text-sand-400">Languages</span>
                        <span>
                          {form.languages
                            .filter((l) => l.language)
                            .map((l) => `${l.language} (${l.level})`)
                            .join(", ") || "---"}
                        </span>
                        <span className="text-sand-500 dark:text-sand-400">Nationality</span>
                        <span>{form.nationality || "---"}</span>
                        <span className="text-sand-500 dark:text-sand-400">Duration</span>
                        <span>{form.duration || "---"}</span>
                        <span className="text-sand-500 dark:text-sand-400">Semester</span>
                        <span>{form.target_semester || "---"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Error */}
                  {error && (
                    <div className="mt-4 p-3 rounded-lg bg-terracotta-50 dark:bg-terracotta-600/10 border border-terracotta-200 dark:border-terracotta-500/30 text-terracotta-500 text-sm font-body">
                      {error}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* ---- Navigation buttons ---- */}
        <div className="flex items-center justify-between mt-6">
          <button
            type="button"
            onClick={goPrev}
            disabled={step === 0}
            className={`btn-secondary gap-1 ${
              step === 0 ? "opacity-0 pointer-events-none" : ""
            }`}
          >
            <ChevronLeft size={16} /> Back
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={goNext}
              disabled={!canAdvance()}
              className={`btn-primary gap-1 ${
                !canAdvance() ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              Continue <ChevronRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="btn-primary gap-2 px-8"
            >
              {submitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Rocket size={18} />
                  Find My Destinations
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
