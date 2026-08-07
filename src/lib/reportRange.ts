export type ReportRange = "week" | "month" | "6months" | "year";

export const RANGE_DAYS: Record<ReportRange, number> = {
  week: 7,
  month: 30,
  "6months": 182,
  year: 365,
};

export const RANGE_LABELS: Record<ReportRange, string> = {
  week: "Last week",
  month: "Last month",
  "6months": "Last 6 months",
  year: "Last year",
};
