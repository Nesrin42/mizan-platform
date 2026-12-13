export type SportKey =
  | "basketball"
  | "tennis"
  | "dart"
  | "pushup"
  | "situp"
  | "plank";

export type SportCategory = "technical" | "strength";

export interface SportSpec {
  key: SportKey;
  name: string;
  shortName: string;
  category: SportCategory;
  categoryLabel: string;
  leftJoints: [number, number, number];
  rightJoints: [number, number, number];
  tripletLabel: string;
  note: string;
  minAngle: number;
  maxAngle: number;
  idealAngle: number;
  direction: "up" | "down" | "hold";
  startAngle: number;
  peakTrigger?: number;
  guide: string;
  description: string;
  okText: string;
  lowText: string;
  highText: string;
}

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface PoseFrame {
  timestamp_ms: number;
  landmarks: LandmarkPoint[];
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
  interests: SportKey[];
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Athlete {
  id: number;
  owner_id: number;
  name: string;
  branch: string;
  default_sport: SportKey;
  meta: string;
  target_accuracy: number;
  personal_references: Record<string, number[]>;
  created_at: string;
}

export interface ShapContribution {
  feature: string;
  label_tr: string;
  percentage: number;
  impact_points: number;
  observed_value: number;
  reference_value: number;
}

export interface FilterMetric {
  noise_reduction_pct: number;
  rmse_vs_raw: number;
  lag_frames: number;
}

export interface AnalysisReport {
  id: number;
  owner_id: number;
  athlete_id: number;
  sport: SportKey;
  side_used: string;
  reference_type: "personal" | "standard";
  alignment_score: number;
  breakdown_risk: number;
  smart_score: number;
  dtw_distance: number;
  peak_angle: number;
  min_angle: number;
  max_angle: number;
  frame_count: number;
  duration_ms: number;
  release_window: {
    start_frame: number;
    peak_frame: number;
    end_frame: number;
    duration_ms: number;
    trimmed_frames: number;
  };
  filter_comparison: {
    selected_filter: string;
    selected_reason: string;
    metrics: Record<"one_euro" | "butterworth" | "moving_average", FilterMetric>;
  };
  feature_metrics: Record<string, number>;
  shap_contributions: ShapContribution[];
  coaching_summary: string;
  coaching_tips: string[];
  series_data: {
    timestamps_ms: number[];
    raw_angles: number[];
    one_euro_angles: number[];
    butterworth_angles: number[];
    moving_avg_angles: number[];
    measured_aligned: number[];
    reference_curve: number[];
    corridor_low: number[];
    corridor_high: number[];
  };
  created_at: string;
}

export interface AnalysisReportSummary {
  id: number;
  athlete_id: number;
  sport: SportKey;
  reference_type: "personal" | "standard";
  alignment_score: number;
  breakdown_risk: number;
  smart_score: number;
  peak_angle: number;
  coaching_summary: string;
  created_at: string;
}
