/* Utility functions: formatters, currency conversion, date helpers */

import type { DestinationCoordinates } from "./types";

/** Normalize destination coordinates from API (GeoJSON Point or legacy lat/lng). */
export function destinationLatLng(
  c: DestinationCoordinates | undefined
): { lat: number; lng: number } | null {
  if (!c) return null;
  if (
    "lat" in c &&
    typeof c.lat === "number" &&
    "lng" in c &&
    typeof c.lng === "number"
  ) {
    return { lat: c.lat, lng: c.lng };
  }
  if ("type" in c && c.type === "Point" && Array.isArray(c.coordinates) && c.coordinates.length >= 2) {
    const [lng, lat] = c.coordinates;
    return { lat, lng };
  }
  return null;
}

export function formatCurrency(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatPercent(value: number, decimals = 0): string {
  return `${(value * (value <= 1 ? 100 : 1)).toFixed(decimals)}%`;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function sentimentEmoji(sentiment: string): string {
  switch (sentiment) {
    case "positive":
      return "\uD83D\uDE0D";
    case "mostly_positive":
      return "\uD83D\uDE0A";
    case "neutral":
      return "\uD83D\uDE10";
    case "mostly_negative":
      return "\uD83D\uDE15";
    case "negative":
      return "\uD83D\uDE1E";
    default:
      return "\uD83D\uDE10";
  }
}

export function visaDifficultyBadge(
  visaType: string
): { label: string; color: "green" | "amber" | "red" } {
  const lower = visaType.toLowerCase();
  if (
    lower.includes("free") ||
    lower.includes("waiver") ||
    lower.includes("no visa")
  ) {
    return { label: "Easy", color: "green" };
  }
  if (
    lower.includes("on arrival") ||
    lower.includes("eta") ||
    lower.includes("electronic")
  ) {
    return { label: "Moderate", color: "amber" };
  }
  return { label: "Complex", color: "red" };
}

export function getScoreColor(score: number): string {
  if (score >= 80) return "text-sage-400";
  if (score >= 60) return "text-ocean-400";
  if (score >= 40) return "text-terracotta-300";
  return "text-terracotta-500";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function generateUserId(): string {
  return `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getStoredUserId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("abroadiq_user_id");
  if (!id) {
    id = generateUserId();
    localStorage.setItem("abroadiq_user_id", id);
  }
  return id;
}

// Country flag emoji from country code or name
const COUNTRY_FLAGS: Record<string, string> = {
  France: "\uD83C\uDDEB\uD83C\uDDF7",
  Germany: "\uD83C\uDDE9\uD83C\uDDEA",
  Spain: "\uD83C\uDDEA\uD83C\uDDF8",
  Italy: "\uD83C\uDDEE\uD83C\uDDF9",
  "United Kingdom": "\uD83C\uDDEC\uD83C\uDDE7",
  UK: "\uD83C\uDDEC\uD83C\uDDE7",
  Japan: "\uD83C\uDDEF\uD83C\uDDF5",
  "South Korea": "\uD83C\uDDF0\uD83C\uDDF7",
  Australia: "\uD83C\uDDE6\uD83C\uDDFA",
  Netherlands: "\uD83C\uDDF3\uD83C\uDDF1",
  Sweden: "\uD83C\uDDF8\uD83C\uDDEA",
  Denmark: "\uD83C\uDDE9\uD83C\uDDF0",
  Norway: "\uD83C\uDDF3\uD83C\uDDF4",
  Portugal: "\uD83C\uDDF5\uD83C\uDDF9",
  "Czech Republic": "\uD83C\uDDE8\uD83C\uDDFF",
  Austria: "\uD83C\uDDE6\uD83C\uDDF9",
  Ireland: "\uD83C\uDDEE\uD83C\uDDEA",
  Switzerland: "\uD83C\uDDE8\uD83C\uDDED",
  Singapore: "\uD83C\uDDF8\uD83C\uDDEC",
  China: "\uD83C\uDDE8\uD83C\uDDF3",
  Brazil: "\uD83C\uDDE7\uD83C\uDDF7",
  Mexico: "\uD83C\uDDF2\uD83C\uDDFD",
  Argentina: "\uD83C\uDDE6\uD83C\uDDF7",
  Chile: "\uD83C\uDDE8\uD83C\uDDF1",
  "New Zealand": "\uD83C\uDDF3\uD83C\uDDFF",
  Belgium: "\uD83C\uDDE7\uD83C\uDDEA",
  Poland: "\uD83C\uDDF5\uD83C\uDDF1",
  Hungary: "\uD83C\uDDED\uD83C\uDDFA",
  Greece: "\uD83C\uDDEC\uD83C\uDDF7",
  Turkey: "\uD83C\uDDF9\uD83C\uDDF7",
  Thailand: "\uD83C\uDDF9\uD83C\uDDED",
  India: "\uD83C\uDDEE\uD83C\uDDF3",
  Canada: "\uD83C\uDDE8\uD83C\uDDE6",
  "Costa Rica": "\uD83C\uDDE8\uD83C\uDDF7",
  Ecuador: "\uD83C\uDDEA\uD83C\uDDE8",
  Peru: "\uD83C\uDDF5\uD83C\uDDEA",
};

export function countryFlag(country: string): string {
  return COUNTRY_FLAGS[country] || "\uD83C\uDF0D";
}
