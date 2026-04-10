"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  Map,
  Grid3X3,
  Filter,
  MapPin,
  DollarSign,
  Star,
  ChevronDown,
  X,
  TrendingUp,
  Users,
  ArrowUpDown,
} from "lucide-react";
import { getDestinations } from "@/lib/api";
import type { Destination, CityMarker } from "@/lib/types";
import {
  formatCurrency,
  countryFlag,
  sentimentEmoji,
  visaDifficultyBadge,
  destinationLatLng,
} from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Coordinate conversion: lat/lng -> SVG viewBox (1000 x 500)        */
/* ------------------------------------------------------------------ */
function latLngToSvg(lat: number, lng: number): { x: number; y: number } {
  return {
    x: (lng + 180) * (1000 / 360),
    y: (90 - lat) * (500 / 180),
  };
}

/* ------------------------------------------------------------------ */
/*  Hard-coded city markers (fallback / initial data)                  */
/* ------------------------------------------------------------------ */
const DEFAULT_MARKERS: CityMarker[] = [
  { slug: "paris", city: "Paris", country: "France", ...latLngToSvg(48.8, 2.3), programs_count: 24, avg_rating: 4.7, monthly_cost: 1450 },
  { slug: "berlin", city: "Berlin", country: "Germany", ...latLngToSvg(52.5, 13.4), programs_count: 18, avg_rating: 4.5, monthly_cost: 1100 },
  { slug: "barcelona", city: "Barcelona", country: "Spain", ...latLngToSvg(41.4, 2.2), programs_count: 20, avg_rating: 4.6, monthly_cost: 1250 },
  { slug: "rome", city: "Rome", country: "Italy", ...latLngToSvg(41.9, 12.5), programs_count: 15, avg_rating: 4.4, monthly_cost: 1300 },
  { slug: "london", city: "London", country: "United Kingdom", ...latLngToSvg(51.5, -0.1), programs_count: 30, avg_rating: 4.3, monthly_cost: 1800 },
  { slug: "tokyo", city: "Tokyo", country: "Japan", ...latLngToSvg(35.7, 139.7), programs_count: 12, avg_rating: 4.8, monthly_cost: 1350 },
  { slug: "seoul", city: "Seoul", country: "South Korea", ...latLngToSvg(37.6, 127.0), programs_count: 10, avg_rating: 4.6, monthly_cost: 1050 },
  { slug: "prague", city: "Prague", country: "Czech Republic", ...latLngToSvg(50.1, 14.4), programs_count: 14, avg_rating: 4.5, monthly_cost: 900 },
  { slug: "amsterdam", city: "Amsterdam", country: "Netherlands", ...latLngToSvg(52.4, 4.9), programs_count: 16, avg_rating: 4.4, monthly_cost: 1400 },
  { slug: "lisbon", city: "Lisbon", country: "Portugal", ...latLngToSvg(38.7, -9.1), programs_count: 11, avg_rating: 4.6, monthly_cost: 950 },
];

/* ------------------------------------------------------------------ */
/*  Region helpers                                                     */
/* ------------------------------------------------------------------ */
const REGIONS: Record<string, string[]> = {
  "All Regions": [],
  "Western Europe": ["France", "Germany", "Spain", "Italy", "United Kingdom", "Netherlands", "Portugal", "Belgium", "Switzerland", "Ireland", "Austria"],
  "Eastern Europe": ["Czech Republic", "Poland", "Hungary"],
  "East Asia": ["Japan", "South Korea", "China", "Singapore"],
  "Scandinavia": ["Sweden", "Denmark", "Norway"],
  "Americas": ["Brazil", "Mexico", "Argentina", "Chile", "Canada", "Costa Rica", "Ecuador", "Peru"],
  "Oceania": ["Australia", "New Zealand"],
};

const SORT_OPTIONS = [
  { value: "cost-asc", label: "Cost: Low to High" },
  { value: "cost-desc", label: "Cost: High to Low" },
  { value: "rating-desc", label: "Rating: High to Low" },
  { value: "programs-desc", label: "Most Programs" },
];

/* ------------------------------------------------------------------ */
/*  Rating -> color for map dots                                       */
/* ------------------------------------------------------------------ */
function ratingColor(rating: number): string {
  if (rating >= 4.6) return "#6E8A69"; // sage-400
  if (rating >= 4.3) return "#2B6B8A"; // ocean-400
  return "#C75B2A"; // terracotta-400
}

function ratingColorTailwind(rating: number): string {
  if (rating >= 4.6) return "text-sage-400";
  if (rating >= 4.3) return "text-ocean-400";
  return "text-terracotta-400";
}

/* ------------------------------------------------------------------ */
/*  Dot radius based on program count                                  */
/* ------------------------------------------------------------------ */
function dotRadius(count: number): number {
  if (count >= 25) return 7;
  if (count >= 15) return 5.5;
  if (count >= 10) return 4.5;
  return 3.5;
}

/* ------------------------------------------------------------------ */
/*  Simplified SVG world map (continent outlines)                      */
/* ------------------------------------------------------------------ */
const CONTINENT_PATHS = [
  // North America
  "M 50,80 L 60,65 75,58 95,52 115,48 140,50 160,55 170,60 175,68 180,80 185,95 190,105 195,115 200,120 195,130 185,140 175,148 170,155 168,160 165,165 155,170 140,168 130,165 120,160 115,155 110,148 100,145 90,140 80,135 70,130 65,125 60,115 55,105 50,95 48,88 Z",
  // Central America
  "M 155,170 L 160,175 165,180 170,185 175,192 172,198 168,202 165,205 160,202 155,198 152,192 150,185 148,178 150,173 Z",
  // South America
  "M 168,205 L 175,210 182,218 188,228 195,240 200,255 205,270 208,285 210,300 212,315 210,330 208,340 205,352 200,362 195,370 188,378 180,382 172,378 165,370 160,360 158,345 155,330 152,312 150,295 148,278 150,262 152,248 155,235 158,225 162,215 Z",
  // Europe
  "M 460,52 L 470,48 480,45 492,42 505,40 518,42 528,48 535,55 540,60 542,68 538,75 530,80 525,85 518,92 512,98 505,102 498,105 490,108 482,110 475,112 468,108 462,102 458,95 456,88 455,80 452,72 455,65 458,58 Z",
  // British Isles
  "M 465,55 L 468,50 472,48 476,50 478,55 476,60 472,62 468,60 465,58 Z",
  // Scandinavia
  "M 498,25 L 505,22 512,20 518,22 522,28 525,35 522,42 518,42 512,38 508,32 502,28 Z",
  // Africa
  "M 475,115 L 488,112 498,115 510,118 520,122 528,128 535,138 540,150 542,162 540,175 538,188 535,200 530,215 525,228 520,240 515,255 510,268 505,278 500,288 495,295 488,300 480,302 472,298 465,292 460,282 455,270 452,258 450,245 448,232 450,218 452,205 455,192 458,178 462,165 465,152 468,140 470,128 472,120 Z",
  // Middle East
  "M 545,85 L 558,82 568,85 578,90 585,98 588,108 585,115 578,120 570,118 562,112 555,105 548,98 545,92 Z",
  // Central/South Asia
  "M 590,80 L 605,75 620,72 638,70 655,72 668,78 678,85 685,95 688,105 685,115 678,122 668,128 658,130 648,128 635,125 625,120 618,115 612,108 605,100 598,92 592,85 Z",
  // Southeast Asia
  "M 685,130 L 698,128 710,132 720,138 728,145 732,155 728,162 720,168 710,172 700,168 692,160 688,150 685,142 Z",
  // Indonesia / Maritime SEA
  "M 700,175 L 712,172 722,175 732,178 740,182 748,180 755,178 760,182 758,188 750,192 740,190 730,188 720,185 710,182 705,180 Z",
  // East Asia (China/Korea/Japan region)
  "M 660,55 L 675,50 690,48 705,50 718,55 728,62 735,72 738,82 735,92 728,100 720,108 710,115 700,118 690,120 682,115 675,108 670,98 665,88 660,78 658,68 Z",
  // Japan
  "M 745,62 L 750,55 755,50 758,55 760,62 758,70 755,78 752,85 748,80 745,72 744,68 Z",
  // Australia
  "M 710,295 L 725,288 740,282 755,280 770,282 785,288 795,298 800,310 802,325 798,338 790,348 778,355 765,358 750,358 738,355 728,348 720,338 715,325 712,312 710,300 Z",
  // Tasmania
  "M 778,362 L 785,360 790,362 792,368 788,372 782,370 778,365 Z",
  // New Zealand
  "M 825,340 L 830,335 835,338 838,345 835,352 830,355 825,350 823,345 Z",
  "M 828,358 L 832,355 836,358 838,365 835,370 830,368 828,362 Z",
  // Greenland
  "M 310,15 L 325,10 340,8 355,10 365,18 368,28 365,38 358,42 348,45 338,42 328,38 320,32 315,25 312,20 Z",
  // Iceland
  "M 420,28 L 428,25 435,28 438,32 435,36 428,38 422,35 420,32 Z",
];

/* ------------------------------------------------------------------ */
/*  Skeleton components                                                */
/* ------------------------------------------------------------------ */
function MapSkeleton() {
  return (
    <div className="relative w-full aspect-[2/1] rounded-xl overflow-hidden bg-white dark:bg-charcoal-100 border border-sand-200 dark:border-charcoal-50">
      <div className="skeleton absolute inset-0" />
      <div className="absolute inset-0 flex items-center justify-center">
        <Globe className="w-12 h-12 text-sand-300 dark:text-charcoal-50 animate-pulse-soft" />
      </div>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="postcard-card p-5 space-y-4">
      <div className="skeleton h-5 w-3/4 rounded" />
      <div className="skeleton h-4 w-1/2 rounded" />
      <div className="flex gap-3 mt-3">
        <div className="skeleton h-8 w-20 rounded" />
        <div className="skeleton h-8 w-16 rounded" />
        <div className="skeleton h-8 w-24 rounded" />
      </div>
      <div className="skeleton h-4 w-2/3 rounded mt-2" />
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: 6 }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Side panel for map marker click                                    */
/* ------------------------------------------------------------------ */
function CityPanel({
  marker,
  destination,
  onClose,
}: {
  marker: CityMarker;
  destination?: Destination;
  onClose: () => void;
}) {
  const visa = destination?.visa_requirements;
  const badge = visa ? visaDifficultyBadge(visa.visa_type) : null;

  return (
    <motion.div
      initial={{ x: 320, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 320, opacity: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="absolute right-0 top-0 bottom-0 w-80 bg-white/95 dark:bg-charcoal-100/95 backdrop-blur-md border-l border-sand-200 dark:border-charcoal-50 shadow-xl z-20 overflow-y-auto"
    >
      <div className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-display text-xl font-semibold text-forest-500 dark:text-cream">
              {countryFlag(marker.country)} {marker.city}
            </h3>
            <p className="font-body text-sm text-forest-400 dark:text-sand-300 mt-0.5">
              {marker.country}
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn-ghost p-1.5 -mr-1.5 -mt-1"
            aria-label="Close panel"
          >
            <X size={18} />
          </button>
        </div>

        {/* Quick stats */}
        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-sand-50 dark:bg-charcoal-200">
            <DollarSign size={18} className="text-terracotta-400 shrink-0" />
            <div>
              <p className="text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400">
                Monthly Cost
              </p>
              <p className="font-body font-semibold text-forest-500 dark:text-cream">
                {formatCurrency(marker.monthly_cost)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-lg bg-sand-50 dark:bg-charcoal-200">
            <Star size={18} className="text-ocean-400 shrink-0" />
            <div>
              <p className="text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400">
                Avg Rating
              </p>
              <p className={`font-body font-semibold ${ratingColorTailwind(marker.avg_rating)}`}>
                {marker.avg_rating.toFixed(1)} / 5.0
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-lg bg-sand-50 dark:bg-charcoal-200">
            <Users size={18} className="text-sage-400 shrink-0" />
            <div>
              <p className="text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400">
                Programs
              </p>
              <p className="font-body font-semibold text-forest-500 dark:text-cream">
                {marker.programs_count} available
              </p>
            </div>
          </div>

          {destination?.review_sentiment && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-sand-50 dark:bg-charcoal-200">
              <span className="text-lg shrink-0">
                {sentimentEmoji(destination.review_sentiment)}
              </span>
              <div>
                <p className="text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400">
                  Student Sentiment
                </p>
                <p className="font-body font-semibold text-forest-500 dark:text-cream capitalize">
                  {destination.review_sentiment.replace("_", " ")}
                </p>
              </div>
            </div>
          )}

          {badge && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-sand-50 dark:bg-charcoal-200">
              <MapPin size={18} className="text-terracotta-300 shrink-0" />
              <div>
                <p className="text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400">
                  Visa Difficulty
                </p>
                <span
                  className={`stamp-badge-${badge.color === "green" ? "green" : badge.color === "amber" ? "blue" : "red"} mt-1`}
                >
                  {badge.label}
                </span>
              </div>
            </div>
          )}
        </div>

        <Link
          href={`/destination/${marker.slug}`}
          className="btn-primary w-full mt-5 text-center"
        >
          <MapPin size={16} />
          View Destination
        </Link>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  SVG World Map                                                      */
/* ------------------------------------------------------------------ */
function WorldMap({
  markers,
  destinations,
  onSelectMarker,
  selectedSlug,
}: {
  markers: CityMarker[];
  destinations: Destination[];
  onSelectMarker: (slug: string | null) => void;
  selectedSlug: string | null;
}) {
  const selectedMarker = markers.find((m) => m.slug === selectedSlug) ?? null;
  const selectedDest = destinations.find((d) => d.slug === selectedSlug);

  return (
    <div className="relative w-full rounded-xl overflow-hidden bg-white dark:bg-charcoal-100 border border-sand-200 dark:border-charcoal-50 shadow-sm">
      <svg
        viewBox="0 0 1000 500"
        className="w-full h-auto"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Background */}
        <rect width="1000" height="500" className="fill-sand-50 dark:fill-charcoal-200" />

        {/* Grid lines */}
        {Array.from({ length: 7 }).map((_, i) => (
          <line
            key={`vgrid-${i}`}
            x1={((i + 1) * 1000) / 8}
            y1="0"
            x2={((i + 1) * 1000) / 8}
            y2="500"
            className="stroke-sand-200 dark:stroke-charcoal-50"
            strokeWidth="0.5"
            strokeDasharray="4 4"
          />
        ))}
        {Array.from({ length: 4 }).map((_, i) => (
          <line
            key={`hgrid-${i}`}
            x1="0"
            y1={((i + 1) * 500) / 5}
            x2="1000"
            y2={((i + 1) * 500) / 5}
            className="stroke-sand-200 dark:stroke-charcoal-50"
            strokeWidth="0.5"
            strokeDasharray="4 4"
          />
        ))}

        {/* Equator */}
        <line
          x1="0" y1="250" x2="1000" y2="250"
          className="stroke-sand-300 dark:stroke-charcoal-50"
          strokeWidth="0.8"
          strokeDasharray="6 3"
          opacity="0.5"
        />

        {/* Continent outlines */}
        {CONTINENT_PATHS.map((d, i) => (
          <path
            key={`continent-${i}`}
            d={d}
            className="fill-sand-200 dark:fill-charcoal-50 stroke-sand-300 dark:stroke-charcoal-50"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        ))}

        {/* City markers */}
        {markers.map((marker) => {
          const r = dotRadius(marker.programs_count);
          const color = ratingColor(marker.avg_rating);
          const isSelected = marker.slug === selectedSlug;

          return (
            <g
              key={marker.slug}
              onClick={() =>
                onSelectMarker(isSelected ? null : marker.slug)
              }
              className="cursor-pointer"
              role="button"
              aria-label={`${marker.city}, ${marker.country}`}
            >
              {/* Pulse ring */}
              <circle
                cx={marker.x}
                cy={marker.y}
                r={r + 4}
                fill={color}
                opacity="0"
                className="animate-pulse-soft"
                style={{ animationDelay: `${Math.random() * 2}s` }}
              >
                <animate
                  attributeName="r"
                  from={r + 2}
                  to={r + 10}
                  dur="2.5s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  from="0.5"
                  to="0"
                  dur="2.5s"
                  repeatCount="indefinite"
                />
              </circle>

              {/* Main dot */}
              <circle
                cx={marker.x}
                cy={marker.y}
                r={isSelected ? r + 2 : r}
                fill={color}
                stroke={isSelected ? "#1A2E1A" : "white"}
                strokeWidth={isSelected ? 2.5 : 1.5}
                className="transition-all duration-300 drop-shadow-md"
              />

              {/* Label on hover / selected */}
              {isSelected && (
                <g>
                  <rect
                    x={marker.x + r + 6}
                    y={marker.y - 12}
                    width={marker.city.length * 7.5 + 16}
                    height={24}
                    rx="4"
                    className="fill-forest-500 dark:fill-charcoal-200"
                  />
                  <text
                    x={marker.x + r + 14}
                    y={marker.y + 3}
                    className="fill-white dark:fill-cream"
                    fontSize="11"
                    fontFamily="'Source Serif 4', Georgia, serif"
                    fontWeight="600"
                  >
                    {marker.city}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Side panel */}
      <AnimatePresence>
        {selectedMarker && (
          <CityPanel
            marker={selectedMarker}
            destination={selectedDest}
            onClose={() => onSelectMarker(null)}
          />
        )}
      </AnimatePresence>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 flex items-center gap-4 px-3 py-2 rounded-lg bg-white/80 dark:bg-charcoal-100/80 backdrop-blur-sm border border-sand-200 dark:border-charcoal-50 text-xs font-mono text-forest-400 dark:text-sand-300">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-sage-400" />
          4.6+
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-ocean-400" />
          4.3+
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-terracotta-400" />
          &lt;4.3
        </span>
        <span className="text-sand-400 dark:text-charcoal-50 ml-1">|</span>
        <span>Dot size = programs</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Destination Card                                                   */
/* ------------------------------------------------------------------ */
function DestinationCard({
  destination,
  marker,
  index,
}: {
  destination: Destination;
  marker?: CityMarker;
  index: number;
}) {
  const cost =
    destination.cost_profile?.total_monthly_moderate ??
    marker?.monthly_cost ??
    0;
  const rating = destination.avg_student_rating ?? marker?.avg_rating ?? 0;
  const sentiment = destination.review_sentiment;
  const visa = destination.visa_requirements;
  const badge = visa ? visaDifficultyBadge(visa.visa_type) : null;
  const programsCount = destination.programs_count ?? marker?.programs_count ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.06, ease: "easeOut" }}
    >
      <Link href={`/destination/${destination.slug}`} className="block">
        <div className="postcard-card p-5 h-full flex flex-col">
          {/* Header */}
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-forest-500 dark:text-cream leading-tight">
                {countryFlag(destination.country)} {destination.city}
              </h3>
              <p className="font-body text-sm text-forest-300 dark:text-sand-400 mt-0.5">
                {destination.country}
              </p>
            </div>
            {rating > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                <Star
                  size={14}
                  className={ratingColorTailwind(rating)}
                  fill="currentColor"
                />
                <span
                  className={`font-mono text-sm font-semibold ${ratingColorTailwind(rating)}`}
                >
                  {rating.toFixed(1)}
                </span>
              </div>
            )}
          </div>

          {/* Stats row */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {cost > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sand-100 dark:bg-charcoal-200 text-xs font-mono text-forest-400 dark:text-sand-300">
                <DollarSign size={12} />
                {formatCurrency(cost)}/mo
              </span>
            )}
            {programsCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sand-100 dark:bg-charcoal-200 text-xs font-mono text-forest-400 dark:text-sand-300">
                <Users size={12} />
                {programsCount} programs
              </span>
            )}
          </div>

          {/* Bottom row */}
          <div className="flex items-center justify-between mt-auto pt-3 border-t border-sand-200 dark:border-charcoal-50">
            {sentiment && (
              <span className="inline-flex items-center gap-1.5 text-sm font-body text-forest-400 dark:text-sand-300">
                <span className="text-base">{sentimentEmoji(sentiment)}</span>
                <span className="capitalize text-xs">
                  {sentiment.replace("_", " ")}
                </span>
              </span>
            )}
            {badge && (
              <span
                className={`stamp-badge-${badge.color === "green" ? "green" : badge.color === "amber" ? "blue" : "red"}`}
              >
                {badge.label}
              </span>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  Empty state                                                        */
/* ------------------------------------------------------------------ */
function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center justify-center py-20 text-center"
    >
      <Globe className="w-16 h-16 text-sand-300 dark:text-charcoal-50 mb-4" />
      <h3 className="font-display text-xl font-semibold text-forest-500 dark:text-cream mb-2">
        No destinations match your filters
      </h3>
      <p className="font-body text-sm text-forest-300 dark:text-sand-400 max-w-md">
        Try adjusting your region, budget, or sort criteria to discover more
        study abroad opportunities around the world.
      </p>
    </motion.div>
  );
}

/* ================================================================== */
/*  MAIN PAGE COMPONENT                                                */
/* ================================================================== */
export default function ExplorePage() {
  /* ---- State ---- */
  const [view, setView] = useState<"map" | "grid">("map");
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMarker, setSelectedMarker] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Filters
  const [region, setRegion] = useState("All Regions");
  const [budgetMin, setBudgetMin] = useState(0);
  const [budgetMax, setBudgetMax] = useState(3000);
  const [sortBy, setSortBy] = useState("cost-asc");

  /* ---- Fetch destinations ---- */
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await getDestinations({ limit: 50 });
        if (!cancelled) setDestinations(data);
      } catch {
        // fallback: use empty array, markers still show
        if (!cancelled) setDestinations([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  /* ---- Merge destinations with default markers ---- */
  const markers = useMemo<CityMarker[]>(() => {
    const merged = DEFAULT_MARKERS.map((dm) => {
      const dest = destinations.find((d) => d.slug === dm.slug);
      if (!dest) return dm;
      return {
        ...dm,
        programs_count: dest.programs_count ?? dm.programs_count,
        avg_rating: dest.avg_student_rating ?? dm.avg_rating,
        monthly_cost:
          dest.cost_profile?.total_monthly_moderate ?? dm.monthly_cost,
      };
    });

    // Also add any destinations not in default markers that have coordinates
    destinations.forEach((d) => {
      const ll = destinationLatLng(d.coordinates);
      if (!merged.find((m) => m.slug === d.slug) && ll) {
        const pos = latLngToSvg(ll.lat, ll.lng);
        merged.push({
          slug: d.slug,
          city: d.city,
          country: d.country,
          x: pos.x,
          y: pos.y,
          programs_count: d.programs_count ?? 5,
          avg_rating: d.avg_student_rating ?? 4.0,
          monthly_cost: d.cost_profile?.total_monthly_moderate ?? 1000,
        });
      }
    });

    return merged;
  }, [destinations]);

  /* ---- Build display list (filtered + sorted) ---- */
  const displayItems = useMemo(() => {
    // Create unified list from destinations merged with markers
    type DisplayItem = {
      slug: string;
      city: string;
      country: string;
      cost: number;
      rating: number;
      programs_count: number;
      destination?: Destination;
      marker?: CityMarker;
    };

    const items: DisplayItem[] = [];
    const seen = new Set<string>();

    // Start with destinations
    destinations.forEach((d) => {
      seen.add(d.slug);
      const m = markers.find((mk) => mk.slug === d.slug);
      items.push({
        slug: d.slug,
        city: d.city,
        country: d.country,
        cost:
          d.cost_profile?.total_monthly_moderate ?? m?.monthly_cost ?? 0,
        rating: d.avg_student_rating ?? m?.avg_rating ?? 0,
        programs_count: d.programs_count ?? m?.programs_count ?? 0,
        destination: d,
        marker: m,
      });
    });

    // Add markers without a destination entry
    markers.forEach((m) => {
      if (seen.has(m.slug)) return;
      items.push({
        slug: m.slug,
        city: m.city,
        country: m.country,
        cost: m.monthly_cost,
        rating: m.avg_rating,
        programs_count: m.programs_count,
        destination: {
          city: m.city,
          country: m.country,
          slug: m.slug,
          programs_count: m.programs_count,
          avg_student_rating: m.avg_rating,
          cost_profile: { total_monthly_moderate: m.monthly_cost } as Destination["cost_profile"],
        } as Destination,
        marker: m,
      });
    });

    // Region filter
    let filtered = items;
    if (region !== "All Regions") {
      const countries = REGIONS[region] ?? [];
      filtered = filtered.filter((d) => countries.includes(d.country));
    }

    // Budget filter
    filtered = filtered.filter(
      (d) => d.cost >= budgetMin && d.cost <= budgetMax
    );

    // Sort
    const [sortField, sortDir] = sortBy.split("-") as [string, string];
    filtered.sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortField === "cost") {
        va = a.cost;
        vb = b.cost;
      } else if (sortField === "rating") {
        va = a.rating;
        vb = b.rating;
      } else if (sortField === "programs") {
        va = a.programs_count;
        vb = b.programs_count;
      }
      return sortDir === "asc" ? va - vb : vb - va;
    });

    return filtered;
  }, [destinations, markers, region, budgetMin, budgetMax, sortBy]);

  /* ---- Filtered markers for map ---- */
  const filteredMarkers = useMemo(() => {
    const slugs = new Set(displayItems.map((d) => d.slug));
    return markers.filter((m) => slugs.has(m.slug));
  }, [markers, displayItems]);

  /* ---- Render ---- */
  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Globe className="text-terracotta-400" size={28} />
            Explore Destinations
          </h1>
          <p className="body-text mt-1">
            Discover study abroad destinations around the world.
          </p>
        </div>

        {/* View toggle */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-sand-200/60 dark:bg-charcoal-200/60 border border-sand-200 dark:border-charcoal-50 shrink-0 self-start sm:self-auto">
          <button
            onClick={() => {
              setView("map");
              setSelectedMarker(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-body font-semibold transition-all duration-200 ${
              view === "map"
                ? "bg-white dark:bg-charcoal-100 text-terracotta-400 shadow-sm"
                : "text-forest-400 dark:text-sand-300 hover:text-forest-500 dark:hover:text-cream"
            }`}
            aria-label="Map view"
          >
            <Map size={16} />
            Map
          </button>
          <button
            onClick={() => setView("grid")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-body font-semibold transition-all duration-200 ${
              view === "grid"
                ? "bg-white dark:bg-charcoal-100 text-terracotta-400 shadow-sm"
                : "text-forest-400 dark:text-sand-300 hover:text-forest-500 dark:hover:text-cream"
            }`}
            aria-label="Grid view"
          >
            <Grid3X3 size={16} />
            Grid
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="postcard-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="btn-ghost gap-1.5"
            aria-expanded={filtersOpen}
          >
            <Filter size={16} />
            Filters
            <ChevronDown
              size={14}
              className={`transition-transform duration-200 ${filtersOpen ? "rotate-180" : ""}`}
            />
          </button>

          {/* Inline quick filters (always visible) */}
          <div className="flex items-center gap-2 ml-auto">
            <label className="flex items-center gap-1.5 text-xs font-mono text-forest-400 dark:text-sand-300">
              <ArrowUpDown size={14} />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="input-field py-1.5 px-2 text-xs w-auto min-w-[140px]"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Expanded filters */}
        <AnimatePresence>
          {filtersOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 mt-4 border-t border-sand-200 dark:border-charcoal-50">
                {/* Region */}
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400 mb-1.5">
                    Region
                  </label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="input-field py-2 text-sm"
                  >
                    {Object.keys(REGIONS).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Budget min */}
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400 mb-1.5">
                    Min Budget ($/mo)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={3000}
                    step={100}
                    value={budgetMin}
                    onChange={(e) => setBudgetMin(Number(e.target.value))}
                    className="w-full accent-terracotta-400"
                  />
                  <div className="flex justify-between text-xs font-mono text-forest-300 dark:text-sand-400 mt-1">
                    <span>{formatCurrency(budgetMin)}</span>
                    <span>{formatCurrency(3000)}</span>
                  </div>
                </div>

                {/* Budget max */}
                <div>
                  <label className="block text-xs font-mono uppercase tracking-wide text-forest-300 dark:text-sand-400 mb-1.5">
                    Max Budget ($/mo)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={3000}
                    step={100}
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(Number(e.target.value))}
                    className="w-full accent-terracotta-400"
                  />
                  <div className="flex justify-between text-xs font-mono text-forest-300 dark:text-sand-400 mt-1">
                    <span>{formatCurrency(0)}</span>
                    <span>{formatCurrency(budgetMax)}</span>
                  </div>
                </div>
              </div>

              {/* Active filter pills */}
              {(region !== "All Regions" || budgetMin > 0 || budgetMax < 3000) && (
                <div className="flex flex-wrap items-center gap-2 pt-3 mt-3 border-t border-sand-200 dark:border-charcoal-50">
                  <span className="text-xs font-mono text-forest-300 dark:text-sand-400">
                    Active:
                  </span>
                  {region !== "All Regions" && (
                    <button
                      onClick={() => setRegion("All Regions")}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-ocean-50 dark:bg-ocean-600/20 text-ocean-400 text-xs font-mono hover:bg-ocean-100 dark:hover:bg-ocean-600/30 transition-colors"
                    >
                      {region}
                      <X size={12} />
                    </button>
                  )}
                  {budgetMin > 0 && (
                    <button
                      onClick={() => setBudgetMin(0)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-terracotta-50 dark:bg-terracotta-600/20 text-terracotta-400 text-xs font-mono hover:bg-terracotta-100 dark:hover:bg-terracotta-600/30 transition-colors"
                    >
                      Min: {formatCurrency(budgetMin)}
                      <X size={12} />
                    </button>
                  )}
                  {budgetMax < 3000 && (
                    <button
                      onClick={() => setBudgetMax(3000)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-terracotta-50 dark:bg-terracotta-600/20 text-terracotta-400 text-xs font-mono hover:bg-terracotta-100 dark:hover:bg-terracotta-600/30 transition-colors"
                    >
                      Max: {formatCurrency(budgetMax)}
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Result count */}
      {!loading && (
        <p className="text-xs font-mono text-forest-300 dark:text-sand-400">
          {displayItems.length} destination{displayItems.length !== 1 ? "s" : ""} found
        </p>
      )}

      {/* Content area */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {view === "map" ? <MapSkeleton /> : <GridSkeleton />}
          </motion.div>
        ) : displayItems.length === 0 ? (
          <EmptyState />
        ) : view === "map" ? (
          <motion.div
            key="map"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.35 }}
          >
            <WorldMap
              markers={filteredMarkers}
              destinations={destinations}
              onSelectMarker={setSelectedMarker}
              selectedSlug={selectedMarker}
            />

            {/* Mini cards beneath map */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-5">
              {filteredMarkers.map((m) => (
                <button
                  key={m.slug}
                  onClick={() =>
                    setSelectedMarker(
                      selectedMarker === m.slug ? null : m.slug
                    )
                  }
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-all duration-200 border ${
                    selectedMarker === m.slug
                      ? "bg-terracotta-50 dark:bg-terracotta-500/10 border-terracotta-300 dark:border-terracotta-500/30"
                      : "bg-white dark:bg-charcoal-100 border-sand-200 dark:border-charcoal-50 hover:border-ocean-300 dark:hover:border-ocean-500/40"
                  }`}
                >
                  <MapPin
                    size={14}
                    className={
                      selectedMarker === m.slug
                        ? "text-terracotta-400"
                        : "text-ocean-400"
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-body font-semibold text-forest-500 dark:text-cream truncate">
                      {m.city}
                    </p>
                    <p className="text-[10px] font-mono text-forest-300 dark:text-sand-400">
                      {formatCurrency(m.monthly_cost)}/mo
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayItems.map((item, i) => (
                <DestinationCard
                  key={item.slug}
                  destination={
                    item.destination ?? {
                      city: item.city,
                      country: item.country,
                      slug: item.slug,
                    }
                  }
                  marker={item.marker}
                  index={i}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
