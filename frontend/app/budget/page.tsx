"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calculator,
  DollarSign,
  Home,
  Utensils,
  Train,
  Music,
  Shield,
  Plane,
  FileCheck,
  PiggyBank,
} from "lucide-react";
import { estimateBudget } from "@/lib/api";
import type { BudgetBreakdown } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

const LIFESTYLES = ["budget", "moderate", "comfortable"] as const;
type Lifestyle = (typeof LIFESTYLES)[number];

const LIFESTYLE_LABELS: Record<Lifestyle, { label: string; desc: string }> = {
  budget: { label: "Budget", desc: "Shared rooms, cook at home, public transit" },
  moderate: { label: "Moderate", desc: "Studio flat, mix of cooking & eating out" },
  comfortable: { label: "Comfortable", desc: "Nice apartment, dining out, taxis" },
};

interface ExpenseItem {
  key: string;
  label: string;
  icon: React.ElementType;
  color: string;
  value: number;
}

const MONTHLY_EXPENSE_KEYS: {
  key: keyof BudgetBreakdown["monthly"];
  label: string;
  icon: React.ElementType;
  color: string;
}[] = [
  { key: "rent", label: "Rent", icon: Home, color: "bg-ocean-400" },
  { key: "food_groceries", label: "Groceries", icon: Utensils, color: "bg-sage-400" },
  { key: "food_dining_out", label: "Dining Out", icon: Utensils, color: "bg-sage-300" },
  { key: "transport", label: "Transport", icon: Train, color: "bg-terracotta-300" },
  { key: "entertainment", label: "Entertainment", icon: Music, color: "bg-terracotta-400" },
  { key: "health_insurance", label: "Insurance", icon: Shield, color: "bg-ocean-300" },
  { key: "utilities", label: "Utilities", icon: DollarSign, color: "bg-sand-500" },
  { key: "internet", label: "Internet", icon: DollarSign, color: "bg-sand-400" },
  { key: "phone", label: "Phone", icon: DollarSign, color: "bg-forest-200" },
];

const ONETIME_EXPENSE_KEYS: {
  key: keyof BudgetBreakdown["one_time"];
  label: string;
  icon: React.ElementType;
  color: string;
}[] = [
  { key: "round_trip_flights", label: "Flights", icon: Plane, color: "bg-ocean-400" },
  { key: "visa_fees", label: "Visa Fees", icon: FileCheck, color: "bg-terracotta-400" },
  { key: "setup_costs", label: "Setup Costs", icon: Home, color: "bg-sage-400" },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export default function BudgetPage() {
  const [city, setCity] = useState("berlin");
  const [lifestyle, setLifestyle] = useState<Lifestyle>("moderate");
  const [duration, setDuration] = useState(5);
  const [budget, setBudget] = useState<BudgetBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const fetchBudget = useCallback(async () => {
    const slug = slugify(city);
    if (!slug) return;
    setLoading(true);
    setError(null);
    setOverrides({});
    try {
      const data = await estimateBudget(slug, lifestyle, duration);
      if (data.error) {
        setError(data.error);
        setBudget(null);
      } else {
        setBudget(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to estimate budget");
      setBudget(null);
    } finally {
      setLoading(false);
    }
  }, [city, lifestyle, duration]);

  useEffect(() => {
    fetchBudget();
  }, [fetchBudget]);

  const getMonthlyValue = (key: string): number => {
    if (overrides[key] !== undefined) return overrides[key];
    if (!budget) return 0;
    return (budget.monthly as Record<string, number>)[key] ?? 0;
  };

  const getOneTimeValue = (key: string): number => {
    if (overrides[`ot_${key}`] !== undefined) return overrides[`ot_${key}`];
    if (!budget) return 0;
    return (budget.one_time as Record<string, number>)[key] ?? 0;
  };

  const totalMonthly = MONTHLY_EXPENSE_KEYS.reduce(
    (sum, item) => sum + getMonthlyValue(item.key),
    0
  );
  const totalOneTime = ONETIME_EXPENSE_KEYS.reduce(
    (sum, item) => sum + getOneTimeValue(item.key),
    0
  );
  const totalTrip = totalMonthly * duration + totalOneTime;
  const maxMonthly = Math.max(
    ...MONTHLY_EXPENSE_KEYS.map((item) => getMonthlyValue(item.key)),
    1
  );

  const handleOverride = (key: string, value: string) => {
    const num = parseFloat(value);
    if (!isNaN(num) && num >= 0) {
      setOverrides((prev) => ({ ...prev, [key]: num }));
    }
  };

  const savingsMonths = [3, 6, 12];

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="section-title mb-2 flex items-center gap-3">
          <Calculator className="text-terracotta-400" size={28} />
          Budget Calculator
        </h1>
        <p className="body-text">
          Estimate your total study abroad costs with an interactive breakdown.
        </p>
      </motion.div>

      {/* Controls */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="postcard-card p-6 space-y-6"
      >
        {/* City input */}
        <div>
          <label className="block text-sm font-body font-semibold text-forest-400 dark:text-sand-300 mb-2">
            City
          </label>
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. berlin, tokyo, barcelona"
            className="input-field"
          />
        </div>

        {/* Lifestyle tabs */}
        <div>
          <label className="block text-sm font-body font-semibold text-forest-400 dark:text-sand-300 mb-2">
            Lifestyle
          </label>
          <div className="flex gap-2">
            {LIFESTYLES.map((ls) => (
              <button
                key={ls}
                onClick={() => setLifestyle(ls)}
                className={`flex-1 px-4 py-3 rounded-lg text-sm font-body transition-all duration-200 border ${
                  lifestyle === ls
                    ? "bg-terracotta-400 text-white border-terracotta-400 font-semibold shadow-sm"
                    : "bg-white dark:bg-charcoal-100 text-forest-400 dark:text-sand-300 border-sand-200 dark:border-charcoal-50 hover:border-terracotta-300"
                }`}
              >
                <span className="block font-semibold">{LIFESTYLE_LABELS[ls].label}</span>
                <span className="block text-xs mt-0.5 opacity-80">
                  {LIFESTYLE_LABELS[ls].desc}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Duration slider */}
        <div>
          <label className="block text-sm font-body font-semibold text-forest-400 dark:text-sand-300 mb-2">
            Duration: <span className="text-terracotta-400">{duration} month{duration !== 1 ? "s" : ""}</span>
          </label>
          <input
            type="range"
            min={1}
            max={12}
            value={duration}
            onChange={(e) => setDuration(parseInt(e.target.value, 10))}
            className="w-full h-2 bg-sand-200 dark:bg-charcoal-50 rounded-full appearance-none cursor-pointer
                       [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5
                       [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-terracotta-400
                       [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer"
          />
          <div className="flex justify-between text-xs font-mono text-sand-400 dark:text-charcoal-50 mt-1">
            <span>1 mo</span>
            <span>6 mo</span>
            <span>12 mo</span>
          </div>
        </div>
      </motion.div>

      {/* Loading */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="postcard-card p-6 space-y-4"
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <div className="skeleton h-8 w-8 rounded-lg" />
                <div className="skeleton h-4 w-24" />
                <div className="flex-1 skeleton h-4 rounded-full" />
                <div className="skeleton h-4 w-16" />
              </div>
            ))}
          </motion.div>
        ) : error ? (
          <motion.div
            key="error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="postcard-card p-8 text-center"
          >
            <DollarSign size={48} className="mx-auto mb-4 text-sand-400" />
            <p className="section-title text-xl mb-2">Could not estimate budget</p>
            <p className="body-text">{error}</p>
          </motion.div>
        ) : budget ? (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            {/* Totals row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="postcard-card p-5 text-center">
                <p className="text-sm font-body text-sand-500 dark:text-sand-300 mb-1">Monthly</p>
                <p className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
                  {formatCurrency(totalMonthly)}
                </p>
              </div>
              <div className="postcard-card p-5 text-center">
                <p className="text-sm font-body text-sand-500 dark:text-sand-300 mb-1">One-Time</p>
                <p className="font-display text-2xl font-bold text-forest-500 dark:text-cream">
                  {formatCurrency(totalOneTime)}
                </p>
              </div>
              <div className="postcard-card p-5 text-center border-2 border-terracotta-300 dark:border-terracotta-400">
                <p className="text-sm font-body text-terracotta-400 mb-1">Total Trip Cost</p>
                <p className="font-display text-3xl font-bold text-terracotta-400">
                  {formatCurrency(totalTrip)}
                </p>
                <p className="text-xs font-mono text-sand-400 dark:text-charcoal-50 mt-1">
                  {duration} month{duration !== 1 ? "s" : ""} in {budget.city}, {budget.country}
                </p>
              </div>
            </div>

            {/* Monthly breakdown */}
            <div className="postcard-card p-6">
              <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream mb-5">
                Monthly Expenses
              </h2>
              <div className="space-y-3">
                {MONTHLY_EXPENSE_KEYS.map((item, i) => {
                  const val = getMonthlyValue(item.key);
                  const Icon = item.icon;
                  const barWidth = maxMonthly > 0 ? (val / maxMonthly) * 100 : 0;
                  const isEditing = editingKey === item.key;

                  return (
                    <motion.div
                      key={item.key}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-center gap-3"
                    >
                      <div className={`w-8 h-8 rounded-lg ${item.color} flex items-center justify-center flex-shrink-0`}>
                        <Icon size={14} className="text-white" />
                      </div>
                      <span className="text-sm font-body text-forest-400 dark:text-sand-300 w-28 flex-shrink-0">
                        {item.label}
                      </span>
                      <div className="flex-1 h-5 bg-sand-200 dark:bg-charcoal-50 rounded-full overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${item.color} opacity-80`}
                          initial={{ width: 0 }}
                          animate={{ width: `${barWidth}%` }}
                          transition={{ duration: 0.5, delay: i * 0.05 }}
                        />
                      </div>
                      {isEditing ? (
                        <input
                          type="number"
                          defaultValue={val}
                          onBlur={(e) => {
                            handleOverride(item.key, e.target.value);
                            setEditingKey(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleOverride(item.key, (e.target as HTMLInputElement).value);
                              setEditingKey(null);
                            }
                          }}
                          autoFocus
                          className="w-20 px-2 py-1 text-sm font-mono text-right bg-white dark:bg-charcoal-200 border border-ocean-300 rounded focus:outline-none"
                        />
                      ) : (
                        <button
                          onClick={() => setEditingKey(item.key)}
                          className="w-20 text-right font-mono text-sm font-semibold text-forest-500 dark:text-cream hover:text-terracotta-400 transition-colors"
                          title="Click to edit"
                        >
                          {formatCurrency(val)}
                        </button>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* One-time costs */}
            <div className="postcard-card p-6">
              <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream mb-5">
                One-Time Costs
              </h2>
              <div className="space-y-3">
                {ONETIME_EXPENSE_KEYS.map((item, i) => {
                  const val = getOneTimeValue(item.key);
                  const Icon = item.icon;
                  const maxOneTime = Math.max(
                    ...ONETIME_EXPENSE_KEYS.map((it) => getOneTimeValue(it.key)),
                    1
                  );
                  const barWidth = maxOneTime > 0 ? (val / maxOneTime) * 100 : 0;
                  const isEditing = editingKey === `ot_${item.key}`;

                  return (
                    <motion.div
                      key={item.key}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-center gap-3"
                    >
                      <div className={`w-8 h-8 rounded-lg ${item.color} flex items-center justify-center flex-shrink-0`}>
                        <Icon size={14} className="text-white" />
                      </div>
                      <span className="text-sm font-body text-forest-400 dark:text-sand-300 w-28 flex-shrink-0">
                        {item.label}
                      </span>
                      <div className="flex-1 h-5 bg-sand-200 dark:bg-charcoal-50 rounded-full overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${item.color} opacity-80`}
                          initial={{ width: 0 }}
                          animate={{ width: `${barWidth}%` }}
                          transition={{ duration: 0.5, delay: i * 0.05 }}
                        />
                      </div>
                      {isEditing ? (
                        <input
                          type="number"
                          defaultValue={val}
                          onBlur={(e) => {
                            handleOverride(`ot_${item.key}`, e.target.value);
                            setEditingKey(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleOverride(`ot_${item.key}`, (e.target as HTMLInputElement).value);
                              setEditingKey(null);
                            }
                          }}
                          autoFocus
                          className="w-20 px-2 py-1 text-sm font-mono text-right bg-white dark:bg-charcoal-200 border border-ocean-300 rounded focus:outline-none"
                        />
                      ) : (
                        <button
                          onClick={() => setEditingKey(`ot_${item.key}`)}
                          className="w-20 text-right font-mono text-sm font-semibold text-forest-500 dark:text-cream hover:text-terracotta-400 transition-colors"
                          title="Click to edit"
                        >
                          {formatCurrency(val)}
                        </button>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Savings goal */}
            <div className="postcard-card p-6">
              <h2 className="font-display text-lg font-semibold text-forest-500 dark:text-cream mb-4 flex items-center gap-2">
                <PiggyBank className="text-terracotta-400" size={20} />
                Savings Goal
              </h2>
              <p className="body-text text-sm mb-4">
                How much you need to save per month to fund your {duration}-month trip.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {savingsMonths.map((months) => {
                  const perMonth = totalTrip / months;
                  return (
                    <motion.div
                      key={months}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 * months }}
                      className="bg-sand-50 dark:bg-charcoal-200 rounded-lg p-4 text-center"
                    >
                      <p className="text-xs font-mono text-sand-500 dark:text-sand-400 mb-1">
                        Save for {months} months
                      </p>
                      <p className="font-display text-xl font-bold text-forest-500 dark:text-cream">
                        {formatCurrency(perMonth)}
                      </p>
                      <p className="text-xs font-body text-sand-400 dark:text-charcoal-50">
                        per month
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Currency note */}
            <p className="text-xs font-mono text-sand-400 dark:text-charcoal-50 text-center">
              All amounts in USD. Click any amount to edit.
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
