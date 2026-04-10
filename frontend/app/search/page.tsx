"use client";

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Filter,
  BookOpen,
  Globe,
  DollarSign,
  MessageCircle,
  FileText,
} from "lucide-react";
import { semanticSearch } from "@/lib/api";
import type { SearchResult } from "@/lib/types";
import { formatPercent } from "@/lib/utils";

const SOURCE_TABS = ["All", "University", "Visa", "Cost", "Reddit", "Blog"] as const;
type SourceTab = (typeof SOURCE_TABS)[number];

const SOURCE_CONFIG: Record<
  string,
  { color: string; bg: string; icon: React.ElementType }
> = {
  University: {
    color: "text-ocean-500 dark:text-ocean-200",
    bg: "bg-ocean-50 dark:bg-ocean-600/30",
    icon: BookOpen,
  },
  Visa: {
    color: "text-terracotta-500 dark:text-terracotta-200",
    bg: "bg-terracotta-50 dark:bg-terracotta-600/30",
    icon: FileText,
  },
  Cost: {
    color: "text-sage-500 dark:text-sage-200",
    bg: "bg-sage-50 dark:bg-sage-500/20",
    icon: DollarSign,
  },
  Reddit: {
    color: "text-terracotta-400 dark:text-terracotta-200",
    bg: "bg-terracotta-50/60 dark:bg-terracotta-600/20",
    icon: MessageCircle,
  },
  Blog: {
    color: "text-forest-400 dark:text-forest-200",
    bg: "bg-forest-50 dark:bg-forest-600/20",
    icon: Globe,
  },
};

const EXAMPLE_QUERIES = [
  "Cheapest cities in Europe for engineering",
  "Do I need a visa for South Korea as a US citizen?",
  "What's student nightlife like in Berlin?",
];

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.35, ease: "easeOut" },
  }),
};

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<SourceTab>("All");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const runSearch = useCallback(
    async (q: string, source: SourceTab) => {
      if (!q.trim()) return;
      setLoading(true);
      setHasSearched(true);
      try {
        const sourceType = source === "All" ? undefined : source.toLowerCase();
        const data = await semanticSearch(q, 10, sourceType);
        setResults(data.results);
      } catch (err) {
        console.error("Search failed:", err);
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query, activeTab);
  };

  const handleChipClick = (q: string) => {
    setQuery(q);
    runSearch(q, activeTab);
  };

  const handleTabChange = (tab: SourceTab) => {
    setActiveTab(tab);
    if (query.trim()) {
      runSearch(query, tab);
    }
  };

  const getSourceInfo = (sourceType: string) => {
    const key = sourceType.charAt(0).toUpperCase() + sourceType.slice(1);
    return (
      SOURCE_CONFIG[key] || {
        color: "text-forest-400 dark:text-sand-300",
        bg: "bg-sand-100 dark:bg-charcoal-100",
        icon: Globe,
      }
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="section-title mb-2">Knowledge Search</h1>
        <p className="body-text">
          Semantic search across our entire study abroad knowledge base.
        </p>
      </motion.div>

      {/* Search input */}
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="relative"
      >
        <Search
          className="absolute left-4 top-1/2 -translate-y-1/2 text-sand-400 dark:text-charcoal-50"
          size={22}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask anything about studying abroad..."
          className="input-field pl-12 pr-28 py-4 text-lg"
        />
        <button type="submit" className="btn-primary absolute right-2 top-1/2 -translate-y-1/2 py-2 px-5">
          <Search size={16} />
          Search
        </button>
      </motion.form>

      {/* Example chips */}
      {!hasSearched && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="flex flex-wrap gap-2"
        >
          {EXAMPLE_QUERIES.map((eq) => (
            <button
              key={eq}
              onClick={() => handleChipClick(eq)}
              className="px-4 py-2 rounded-full text-sm font-body
                         bg-white dark:bg-charcoal-100
                         border border-sand-300 dark:border-charcoal-50
                         text-forest-400 dark:text-sand-300
                         hover:border-terracotta-300 hover:text-terracotta-400
                         dark:hover:border-terracotta-400 dark:hover:text-terracotta-300
                         transition-all duration-200"
            >
              {eq}
            </button>
          ))}
        </motion.div>
      )}

      {/* Source tabs */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="flex items-center gap-1 overflow-x-auto pb-1"
      >
        <Filter size={16} className="text-sand-400 dark:text-charcoal-50 mr-2 flex-shrink-0" />
        {SOURCE_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => handleTabChange(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-body whitespace-nowrap transition-all duration-200 ${
              activeTab === tab
                ? "bg-terracotta-400 text-white font-semibold shadow-sm"
                : "bg-white dark:bg-charcoal-100 text-forest-400 dark:text-sand-300 border border-sand-200 dark:border-charcoal-50 hover:bg-sand-100 dark:hover:bg-charcoal-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </motion.div>

      {/* Results */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="skeleton"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-4"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="postcard-card p-6 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="skeleton h-6 w-20 rounded-full" />
                  <div className="skeleton h-4 w-32" />
                </div>
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-3/4" />
                <div className="flex items-center gap-3">
                  <div className="skeleton h-3 w-48 rounded-full" />
                  <div className="skeleton h-5 w-16 rounded-full" />
                </div>
              </div>
            ))}
          </motion.div>
        ) : hasSearched && results.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="text-center py-16"
          >
            <Search size={48} className="mx-auto mb-4 text-sand-400 dark:text-charcoal-50" />
            <p className="section-title text-xl mb-2">No results found</p>
            <p className="body-text">Try a different query.</p>
          </motion.div>
        ) : (
          <motion.div key="results" className="space-y-4">
            {results.map((result, i) => {
              const info = getSourceInfo(result.source_type);
              const Icon = info.icon;
              const scorePercent = Math.round(result.score * 100);

              return (
                <motion.div
                  key={result.id}
                  custom={i}
                  variants={cardVariants}
                  initial="hidden"
                  animate="visible"
                  className="postcard-card p-6 space-y-3"
                >
                  {/* Top row: source badge + destination */}
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold uppercase tracking-wide ${info.bg} ${info.color}`}
                      >
                        <Icon size={12} />
                        {result.source_type}
                      </span>
                      {result.city && (
                        <span className="text-sm font-body text-sand-500 dark:text-sand-300">
                          {result.city}
                          {result.country ? `, ${result.country}` : ""}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-sm font-bold text-terracotta-400">
                      {formatPercent(result.score)}
                    </span>
                  </div>

                  {/* Content snippet */}
                  <p className="body-text text-sm line-clamp-3">{result.content}</p>

                  {/* Relevance bar */}
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-sand-400 dark:text-charcoal-50 w-20 flex-shrink-0">
                      Relevance
                    </span>
                    <div className="flex-1 h-2 bg-sand-200 dark:bg-charcoal-50 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-terracotta-300 to-terracotta-400"
                        initial={{ width: 0 }}
                        animate={{ width: `${scorePercent}%` }}
                        transition={{ duration: 0.6, delay: i * 0.08 + 0.2, ease: "easeOut" }}
                      />
                    </div>
                    <span className="text-xs font-mono text-forest-400 dark:text-sand-300 w-10 text-right">
                      {scorePercent}%
                    </span>
                  </div>

                  {/* Destination tag */}
                  {result.destination_slug && (
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono bg-sand-100 dark:bg-charcoal-200 text-forest-300 dark:text-sand-400">
                        <Globe size={10} />
                        {result.destination_slug}
                      </span>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
