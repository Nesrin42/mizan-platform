import type { PlanTier } from "@/lib/types";

export const PLAN_QUOTAS: Record<
  PlanTier,
  { maxAthletes: number; maxMembers: number; label: string }
> = {
  studio: { maxAthletes: 15, maxMembers: 3, label: "Stüdyo" },
  club: { maxAthletes: 120, maxMembers: 20, label: "Kulüp" },
  enterprise: { maxAthletes: 2000, maxMembers: 250, label: "Kurumsal" },
};
