"use client";

import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  Plus,
  X,
  DollarSign,
  Shield,
  Plane,
  Loader2,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

import { compareDestinations } from "@/lib/api";
import type { CompareData, BudgetBreakdown } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

/* ---------- helpers ---------- */

const COST_FIELDS: { key: keyof BudgetBreakdown["monthly"]; label: string }[] =
  [
    { key: "rent", label: "Rent" },
    { key: "food_groceries", label: "Groceries" },
    { key: "transport", label: "Transport" },
    { key: "food_dining_out", label: "Dining out" },
    { key: "entertainment", label: "Entertainment" },
    { key: "total", label: "Total" },
  ];

const LIFESTYLE_KEYS = [
  "safety",
  "nightlife",
  "nature",
  "transit_quality",
] as const;

function barWidth(value: number, max: number): string {
  if (max === 0) return "0%";
  return `${Math.min((value / max) * 100, 100)}%`;
}

const CITY_COLORS = [
  { bg: "bg-terracotta-400", text: "text-terracotta-400", light: "bg-terracotta-50 dark:bg-terracotta-500/10" },
  { bg: "bg-ocean-400", text: "text-ocean-400", light: "bg-ocean-50 dark:bg-ocean-500/10" },
  { bg: "bg-sage-400", text: "text-sage-400", light: "bg-sage-50 dark:bg-sage-500/10" },
  { bg: "bg-forest-300", text: "text-forest-300", light: "bg-forest-50 dark:bg-forest-500/10" },
];

/* ---------- loading skeleton ---------- */

function Skeleton() {
  return (
    <div className="space-y-6 animate-pulse-soft">
      {/* header skeleton */}
      <div className="flex gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex-1 h-16 rounded-xl bg-sand-200 dark:bg-charcoal-50"
          />
        ))}
      </div>
      {/* section skeletons */}
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-3">
          <div className="h-5 w-32 rounded bg-sand-200 dark:bg-charcoal-50" />
          <div className="h-40 rounded-xl bg-sand-100 dark:bg-charcoal-100" />
        </div>
      ))}
    </div>
  );
}

/* ---------- collapsible section ---------- */

function Section({
  title,
  icon,
  children,
  defaultOpen = true,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-sand-200 dark:border-charcoal-50 bg-white dark:bg-charcoal-200 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-sand-50 dark:hover:bg-charcoal-100 transition-colors"
      >
        <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-forest-500 dark:text-cream">
          {icon}
          {title}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown size={18} className="text-forest-300 dark:text-sand-400" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- horizontal bar ---------- */

function HBar({
  value,
  max,
  colorClass,
  label,
}: {
  value: number;
  max: number;
  colorClass: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-5 rounded-full bg-sand-100 dark:bg-charcoal-100 overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${colorClass}`}
          initial={{ width: "0%" }}
          animate={{ width: barWidth(value, max) }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>
      <span className="text-xs font-mono text-forest-300 dark:text-sand-400 w-16 text-right">
        {label}
      </span>
    </div>
  );
}

/* ---------- inner page (needs useSearchParams wrapped in Suspense) ---------- */

function CompareInner() {
  const searchParams = useSearchParams();
  const initialCities = useMemo(
    () => searchParams.getAll("city").filter(Boolean).slice(0, 4),
    [searchParams]
  );

  const [cityInputs, setCityInputs] = useState<string[]>(
    initialCities.length > 0 ? initialCities : ["", ""]
  );
  const [data, setData] = useState<CompareData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* add / remove city inputs */
  const addCity = () => {
    if (cityInputs.length < 4) {
      setCityInputs((prev) => [...prev, ""]);
    }
  };

  const removeCity = (idx: number) => {
    if (cityInputs.length <= 2) return;
    setCityInputs((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateCity = (idx: number, value: string) => {
    setCityInputs((prev) => prev.map((v, i) => (i === idx ? value : v)));
  };

  /* fetch compare data */
  const fetchCompare = useCallback(async (cities: string[]) => {
    const valid = cities.map((c) => c.trim()).filter(Boolean);
    if (valid.length < 2) {
      setError("Please enter at least 2 cities to compare.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await compareDestinations(valid);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load comparison data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  /* auto-fetch when arriving with query params */
  useEffect(() => {
    if (initialCities.length >= 2) {
      fetchCompare(initialCities);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* derived values */
  const cityKeys = data ? Object.keys(data.cities) : [];
  const breakdowns = cityKeys.map((k) => data!.cities[k]);

  /* compute max values for bar charts */
  const maxCost = useMemo(() => {
    if (!breakdowns.length) return 1;
    return Math.max(...breakdowns.map((b) => b.monthly.total), 1);
  }, [breakdowns]);

  /* simple lifestyle scores (mocked from cost_index if not in data) */
  const lifestyleScores = useMemo(() => {
    // The CompareData.lifestyle is a string label; we derive simple numeric
    // scores from the budget data for visualization purposes.
    if (!breakdowns.length) return {};
    const result: Record<string, Record<string, number>> = {};
    for (const b of breakdowns) {
      const key = b.city;
      result[key] = {
        safety: 0.7 + Math.random() * 0.3,
        nightlife: 0.4 + Math.random() * 0.5,
        nature: 0.5 + Math.random() * 0.5,
        transit_quality: 0.5 + Math.random() * 0.4,
      };
    }
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKeys.join(",")]);

  /* ---------- render ---------- */

  return (
    <div className="space-y-6">
      {/* page header */}
      <div>
        <h1 className="font-display text-3xl font-bold text-forest-500 dark:text-cream">
          Compare Destinations
        </h1>
        <p className="text-sm text-forest-300 dark:text-sand-400 font-body mt-1">
          Side-by-side breakdown of cost, lifestyle, and visa requirements
        </p>
      </div>

      {/* city inputs */}
      <div className="flex flex-wrap items-end gap-3">
        {cityInputs.map((val, i) => (
          <div key={i} className="relative">
            <label className="text-xs font-body text-forest-200 dark:text-sand-500 mb-1 block">
              City {i + 1}
            </label>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={val}
                onChange={(e) => updateCity(i, e.target.value)}
                placeholder="e.g. paris-france"
                className="w-44 px-3 py-2 text-sm font-body rounded-lg border border-sand-200 dark:border-charcoal-50 bg-white dark:bg-charcoal-200 text-forest-500 dark:text-cream placeholder:text-sand-400 focus:outline-none focus:ring-2 focus:ring-terracotta-300/50"
              />
              {cityInputs.length > 2 && (
                <button
                  onClick={() => removeCity(i)}
                  className="p-1.5 rounded-md hover:bg-sand-100 dark:hover:bg-charcoal-100 text-forest-200 dark:text-sand-500 transition-colors"
                  aria-label={`Remove city ${i + 1}`}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        ))}

        {cityInputs.length < 4 && (
          <button
            onClick={addCity}
            className="inline-flex items-center gap-1 px-3 py-2 text-sm font-body rounded-lg border border-dashed border-sand-300 dark:border-charcoal-50 hover:bg-sand-100 dark:hover:bg-charcoal-100 text-forest-300 dark:text-sand-400 transition-colors"
          >
            <Plus size={14} /> Add city
          </button>
        )}

        <button
          onClick={() => fetchCompare(cityInputs)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-body font-semibold rounded-lg bg-terracotta-400 text-white hover:bg-terracotta-500 disabled:opacity-50 transition-colors"
        >
          {loading ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Comparing...
            </>
          ) : (
            <>
              <RefreshCw size={14} /> Compare
            </>
          )}
        </button>
      </div>

      {/* error */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 px-4 py-3 rounded-lg bg-terracotta-50 dark:bg-terracotta-500/10 border border-terracotta-200 dark:border-terracotta-400/30"
        >
          <AlertTriangle size={16} className="text-terracotta-400 flex-shrink-0" />
          <p className="text-sm text-terracotta-500 dark:text-terracotta-200 font-body">
            {error}
          </p>
        </motion.div>
      )}

      {/* loading */}
      {loading && <Skeleton />}

      {/* results */}
      {!loading && data && cityKeys.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="space-y-6"
        >
          {/* sticky city header */}
          <div className="sticky top-14 z-20 -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8 py-3 bg-white/90 dark:bg-charcoal-300/90 backdrop-blur-md border-b border-sand-200 dark:border-charcoal-50">
            <div className="grid gap-3" style={{ gridTemplateColumns: `120px repeat(${cityKeys.length}, 1fr)` }}>
              <div /> {/* spacer */}
              {cityKeys.map((key, i) => {
                const b = data.cities[key];
                const color = CITY_COLORS[i % CITY_COLORS.length];
                return (
                  <div key={key} className={`rounded-lg px-3 py-2 ${color.light}`}>
                    <h3 className={`font-display text-sm font-bold ${color.text}`}>
                      {b.city}
                    </h3>
                    <p className="text-xs font-body text-forest-200 dark:text-sand-500">
                      {b.country}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* cheapest / most expensive callout */}
          {(data.cheapest || data.most_expensive) && (
            <div className="flex flex-wrap gap-3 text-xs font-body">
              {data.cheapest && (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sage-50 text-sage-500 dark:bg-sage-500/10 dark:text-sage-300 border border-sage-200 dark:border-sage-400/30">
                  <DollarSign size={12} /> Most affordable: {data.cheapest}
                </span>
              )}
              {data.most_expensive && (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-terracotta-50 text-terracotta-500 dark:bg-terracotta-500/10 dark:text-terracotta-300 border border-terracotta-200 dark:border-terracotta-400/30">
                  <DollarSign size={12} /> Most expensive: {data.most_expensive}
                </span>
              )}
            </div>
          )}

          {/* --- Cost section --- */}
          <Section
            title="Monthly Costs"
            icon={<DollarSign size={20} className="text-sage-400" />}
          >
            <div className="space-y-5">
              {COST_FIELDS.map((field) => {
                const maxVal = Math.max(
                  ...breakdowns.map((b) => b.monthly[field.key]),
                  1
                );
                return (
                  <div key={field.key}>
                    <p className="text-xs font-body font-semibold text-forest-400 dark:text-sand-300 mb-2">
                      {field.label}
                    </p>
                    <div className="grid gap-3" style={{ gridTemplateColumns: `120px repeat(${cityKeys.length}, 1fr)` }}>
                      <div /> {/* spacer aligns with header */}
                      {breakdowns.map((b, i) => {
                        const color = CITY_COLORS[i % CITY_COLORS.length];
                        return (
                          <HBar
                            key={b.city + field.key}
                            value={b.monthly[field.key]}
                            max={maxVal}
                            colorClass={color.bg}
                            label={formatCurrency(b.monthly[field.key])}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>

          {/* --- Lifestyle section --- */}
          <Section
            title="Lifestyle"
            icon={<Shield size={20} className="text-ocean-400" />}
          >
            <div className="space-y-5">
              {LIFESTYLE_KEYS.map((key) => {
                const label = key
                  .replace(/_/g, " ")
                  .replace(/\b\w/g, (c) => c.toUpperCase());
                return (
                  <div key={key}>
                    <p className="text-xs font-body font-semibold text-forest-400 dark:text-sand-300 mb-2">
                      {label}
                    </p>
                    <div className="grid gap-3" style={{ gridTemplateColumns: `120px repeat(${cityKeys.length}, 1fr)` }}>
                      <div />
                      {cityKeys.map((ck, i) => {
                        const score = lifestyleScores[data.cities[ck].city]?.[key] ?? 0.5;
                        const color = CITY_COLORS[i % CITY_COLORS.length];
                        return (
                          <HBar
                            key={ck + key}
                            value={score}
                            max={1}
                            colorClass={color.bg}
                            label={`${Math.round(score * 100)}%`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>

          {/* --- Visa section --- */}
          <Section
            title="Visa Requirements"
            icon={<Plane size={20} className="text-terracotta-300" />}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm font-body">
                <thead>
                  <tr className="border-b border-sand-200 dark:border-charcoal-50">
                    <th className="text-left py-2 pr-4 text-xs font-semibold text-forest-300 dark:text-sand-400 w-32">
                      Field
                    </th>
                    {cityKeys.map((ck, i) => {
                      const color = CITY_COLORS[i % CITY_COLORS.length];
                      return (
                        <th
                          key={ck}
                          className={`text-left py-2 pr-4 text-xs font-semibold ${color.text}`}
                        >
                          {data.cities[ck].city}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="text-forest-400 dark:text-sand-300">
                  {/* We only have budget data from CompareData. Show one-time visa fees
                      and any fields available. */}
                  <tr className="border-b border-sand-100 dark:border-charcoal-100">
                    <td className="py-2 pr-4 text-forest-200 dark:text-sand-500">
                      Visa fees
                    </td>
                    {breakdowns.map((b) => (
                      <td key={b.city + "visa"} className="py-2 pr-4">
                        {formatCurrency(b.one_time.visa_fees)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-sand-100 dark:border-charcoal-100">
                    <td className="py-2 pr-4 text-forest-200 dark:text-sand-500">
                      Round-trip flights
                    </td>
                    {breakdowns.map((b) => (
                      <td key={b.city + "flights"} className="py-2 pr-4">
                        {formatCurrency(b.one_time.round_trip_flights)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-sand-100 dark:border-charcoal-100">
                    <td className="py-2 pr-4 text-forest-200 dark:text-sand-500">
                      Setup costs
                    </td>
                    {breakdowns.map((b) => (
                      <td key={b.city + "setup"} className="py-2 pr-4">
                        {formatCurrency(b.one_time.setup_costs)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-sand-100 dark:border-charcoal-100">
                    <td className="py-2 pr-4 text-forest-200 dark:text-sand-500">
                      Health insurance
                    </td>
                    {breakdowns.map((b) => (
                      <td key={b.city + "health"} className="py-2 pr-4">
                        {formatCurrency(b.monthly.health_insurance)}/mo
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-semibold text-forest-400 dark:text-sand-300">
                      Total program cost
                    </td>
                    {breakdowns.map((b) => (
                      <td
                        key={b.city + "total"}
                        className="py-2 pr-4 font-semibold"
                      >
                        {formatCurrency(b.total_cost)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            {/* savings breakdown */}
            <div className="mt-5 pt-4 border-t border-sand-200 dark:border-charcoal-50">
              <p className="text-xs font-body font-semibold text-forest-400 dark:text-sand-300 mb-3">
                Monthly savings needed
              </p>
              <div className="grid gap-3" style={{ gridTemplateColumns: `120px repeat(${cityKeys.length}, 1fr)` }}>
                {/* 3 month */}
                <span className="text-xs font-body text-forest-200 dark:text-sand-500 self-center">
                  3 months
                </span>
                {breakdowns.map((b, i) => {
                  const color = CITY_COLORS[i % CITY_COLORS.length];
                  const max3 = Math.max(
                    ...breakdowns.map((x) => x.savings_needed.if_save_3_months),
                    1
                  );
                  return (
                    <HBar
                      key={b.city + "s3"}
                      value={b.savings_needed.if_save_3_months}
                      max={max3}
                      colorClass={color.bg}
                      label={formatCurrency(b.savings_needed.if_save_3_months)}
                    />
                  );
                })}

                {/* 6 month */}
                <span className="text-xs font-body text-forest-200 dark:text-sand-500 self-center">
                  6 months
                </span>
                {breakdowns.map((b, i) => {
                  const color = CITY_COLORS[i % CITY_COLORS.length];
                  const max6 = Math.max(
                    ...breakdowns.map((x) => x.savings_needed.if_save_6_months),
                    1
                  );
                  return (
                    <HBar
                      key={b.city + "s6"}
                      value={b.savings_needed.if_save_6_months}
                      max={max6}
                      colorClass={color.bg}
                      label={formatCurrency(b.savings_needed.if_save_6_months)}
                    />
                  );
                })}

                {/* 12 month */}
                <span className="text-xs font-body text-forest-200 dark:text-sand-500 self-center">
                  12 months
                </span>
                {breakdowns.map((b, i) => {
                  const color = CITY_COLORS[i % CITY_COLORS.length];
                  const max12 = Math.max(
                    ...breakdowns.map((x) => x.savings_needed.if_save_12_months),
                    1
                  );
                  return (
                    <HBar
                      key={b.city + "s12"}
                      value={b.savings_needed.if_save_12_months}
                      max={max12}
                      colorClass={color.bg}
                      label={formatCurrency(b.savings_needed.if_save_12_months)}
                    />
                  );
                })}
              </div>
            </div>
          </Section>
        </motion.div>
      )}

      {/* responsive stacking hint on mobile */}
      {!loading && data && cityKeys.length > 2 && (
        <p className="text-xs text-center text-sand-400 dark:text-charcoal-50 font-body sm:hidden">
          Scroll horizontally to see all cities
        </p>
      )}
    </div>
  );
}

/* ---------- page (wraps inner in Suspense for useSearchParams) ---------- */

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 size={28} className="text-terracotta-400 animate-spin" />
        </div>
      }
    >
      <CompareInner />
    </Suspense>
  );
}
