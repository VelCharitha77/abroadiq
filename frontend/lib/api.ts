/* Typed fetch wrappers for all AbroadIQ backend routes */

import type {
  UserProfile,
  Program,
  Destination,
  RecommendationResponse,
  SearchResult,
  CompareData,
  BudgetBreakdown,
  ScrapeResult,
  EvalResult,
  Voice,
  CityGuideResult,
  PaginatedResponse,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

async function fetchJSON<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const url = `${API_URL}${path}`;
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `API error: ${res.status}`);
  }

  return res.json();
}

// --- Scraping ---

export async function triggerScrape(
  category: string,
  urls?: string[]
): Promise<ScrapeResult> {
  return fetchJSON("/scrape", {
    method: "POST",
    body: JSON.stringify({ category, urls }),
  });
}

// --- Programs ---

export async function getPrograms(params?: {
  major?: string;
  country?: string;
  budget_max?: number;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Program>> {
  const query = new URLSearchParams();
  if (params?.major) query.set("major", params.major);
  if (params?.country) query.set("country", params.country);
  if (params?.budget_max) query.set("budget_max", String(params.budget_max));
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return fetchJSON(`/programs${qs ? `?${qs}` : ""}`);
}

// --- Recommendations ---

export async function getRecommendations(
  userId: string
): Promise<RecommendationResponse> {
  return fetchJSON("/recommend", {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  });
}

// --- Search ---

export async function semanticSearch(
  query: string,
  topK = 5,
  sourceType?: string
): Promise<{ results: SearchResult[] }> {
  return fetchJSON("/search", {
    method: "POST",
    body: JSON.stringify({ query, top_k: topK, source_type: sourceType }),
  });
}

// --- Compare ---

export async function compareDestinations(
  cities: string[]
): Promise<CompareData> {
  return fetchJSON("/compare", {
    method: "POST",
    body: JSON.stringify({ cities }),
  });
}

// --- Voice ---

export async function generateCityGuide(
  destinationSlug: string,
  voiceId?: string
): Promise<CityGuideResult> {
  return fetchJSON("/voice", {
    method: "POST",
    body: JSON.stringify({ destination_slug: destinationSlug, voice_id: voiceId }),
  });
}

export function getCityGuideAudioUrl(
  destinationSlug: string,
  voiceId?: string
): string {
  const params = new URLSearchParams({ destination_slug: destinationSlug });
  if (voiceId) params.set("voice_id", voiceId);
  return `${API_URL}/voice/stream?${params}`;
}

// --- Eval ---

export async function getEvalMetrics(): Promise<EvalResult> {
  return fetchJSON("/eval");
}

// --- User Profile ---

export async function saveUserProfile(
  profile: Partial<UserProfile>
): Promise<{ status: string; user_id: string }> {
  return fetchJSON("/user/profile", {
    method: "POST",
    body: JSON.stringify(profile),
  });
}

export async function getUserProfile(
  userId: string
): Promise<UserProfile | null> {
  try {
    return await fetchJSON(`/user/profile?user_id=${userId}`);
  } catch {
    return null;
  }
}

// --- Destinations ---

export async function getDestinations(params?: {
  country?: string;
  limit?: number;
}): Promise<Destination[]> {
  const query = new URLSearchParams();
  if (params?.country) query.set("country", params.country);
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return fetchJSON(`/destinations${qs ? `?${qs}` : ""}`);
}

export async function getDestination(slug: string): Promise<Destination> {
  return fetchJSON(`/destinations/${slug}`);
}

// --- Budget ---

export async function estimateBudget(
  citySlug: string,
  lifestyle = "moderate",
  durationMonths = 5
): Promise<BudgetBreakdown> {
  return fetchJSON("/budget", {
    method: "POST",
    body: JSON.stringify({
      city_slug: citySlug,
      lifestyle,
      duration_months: durationMonths,
    }),
  });
}
