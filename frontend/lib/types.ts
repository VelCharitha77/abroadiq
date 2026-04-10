/* AbroadIQ TypeScript interfaces */

export interface UserProfile {
  user_id: string;
  name: string;
  university: string;
  major: string;
  gpa_range: string;
  year_of_study: number;
  preferred_regions: string[];
  preferred_climate: string;
  city_size_preference: string;
  interests: string[];
  budget_monthly: number;
  languages: LanguageProficiency[];
  nationality: string;
  preferred_duration: string;
  target_semester: string;
  created_at?: string;
  updated_at?: string;
}

export interface LanguageProficiency {
  language: string;
  level: "beginner" | "intermediate" | "advanced" | "native";
}

export interface Program {
  _id?: string;
  program_name: string;
  university: string;
  country: string;
  city: string;
  duration: string;
  credits_transferable: number;
  language_of_instruction: string;
  tuition_cost_usd: number;
  application_deadline: string;
  eligibility_requirements: string[];
  eligible_majors: string[];
  student_testimonials: string[];
  description: string;
  url: string;
  source: string;
}

/** MongoDB 2dsphere uses GeoJSON Point; legacy API responses may use { lat, lng }. */
export type DestinationCoordinates =
  | { lat: number; lng: number }
  | { type: "Point"; coordinates: [number, number] };

export interface Destination {
  _id?: string;
  city: string;
  country: string;
  slug: string;
  coordinates?: DestinationCoordinates;
  cost_profile?: CostProfile;
  visa_requirements?: VisaRequirement;
  hero_image?: string;
  programs_count?: number;
  avg_student_rating?: number;
  review_sentiment?: string;
}

export interface CostProfile {
  city: string;
  country: string;
  currency: string;
  rent_studio_usd: number;
  rent_shared_usd: number;
  groceries_monthly_usd: number;
  transport_pass_usd: number;
  dining_out_meal_usd: number;
  utilities_monthly_usd: number;
  internet_monthly_usd: number;
  total_monthly_budget: number;
  total_monthly_moderate: number;
  total_monthly_comfortable: number;
  cost_index: number;
}

export interface VisaRequirement {
  destination_country: string;
  visa_type: string;
  processing_time: string;
  required_documents: string[];
  cost_usd: number;
  interview_required: boolean;
  work_rights: string;
  max_stay_duration: string;
}

export interface Recommendation {
  city: string;
  country: string;
  destination_slug: string;
  match_score: number;
  explanation: string;
  highlights: string[];
  caveat: string;
  estimated_monthly_cost: number;
  visa_type: string;
  program_name: string;
  judge_scores: Record<string, number>;
  judge_average: number;
  judge_pass: boolean;
  judge_feedback: string;
  cost_profile?: CostProfile;
  visa_requirements?: VisaRequirement;
}

export interface RecommendationResponse {
  recommendations: Recommendation[];
  metadata: {
    user_id: string;
    query_count: number;
    candidates_found: number;
    latency_ms: number;
  };
}

export interface SearchResult {
  id: string;
  content: string;
  score: number;
  source_type: string;
  destination_slug: string;
  country: string;
  city: string;
  metadata: Record<string, unknown>;
}

export interface CompareData {
  cities: Record<string, BudgetBreakdown>;
  cheapest: string | null;
  most_expensive: string | null;
  lifestyle: string;
}

export interface BudgetBreakdown {
  city: string;
  country: string;
  lifestyle: string;
  duration_months: number;
  currency: string;
  monthly: {
    rent: number;
    food_groceries: number;
    food_dining_out: number;
    transport: number;
    utilities: number;
    internet: number;
    entertainment: number;
    health_insurance: number;
    phone: number;
    total: number;
  };
  one_time: {
    round_trip_flights: number;
    visa_fees: number;
    setup_costs: number;
    total: number;
  };
  total_cost: number;
  savings_needed: {
    if_save_3_months: number;
    if_save_6_months: number;
    if_save_12_months: number;
  };
  error?: string;
}

export interface ScrapeResult {
  pages_processed: number;
  pages_success: number;
  pages_failed: number;
  items_extracted: number;
  bytes_downloaded: number;
  duration_seconds: number;
  errors: Array<{ url: string; error: string }>;
}

export interface EvalMetrics {
  faithfulness: number;
  answer_relevancy: number;
  context_precision: number;
  context_recall: number;
}

export interface EvalResult {
  metrics: EvalMetrics;
  sample_size: number;
  latency_ms: number;
  results: Array<{
    question: string;
    answer: string;
    ground_truth: string;
    scores: EvalMetrics;
  }>;
}

export interface Voice {
  voice_id: string;
  name: string;
  category: string;
  description: string;
  preview_url: string;
  labels: Record<string, string>;
}

export interface CityGuideResult {
  script: string;
  voice_id: string;
  cache_hit: boolean;
  cache_key: string;
  latency_ms?: number;
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

// City coordinates for the SVG world map
export interface CityMarker {
  slug: string;
  city: string;
  country: string;
  x: number; // SVG x coordinate (0-1000)
  y: number; // SVG y coordinate (0-500)
  programs_count: number;
  avg_rating: number;
  monthly_cost: number;
}
