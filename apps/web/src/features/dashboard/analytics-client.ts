import { ApiError } from "@/lib/api-client";
import type { AnalyticsDashboard, AnalyticsFilters } from "./analytics.types";

function makeQuery(filters: AnalyticsFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  return query.toString();
}

export async function fetchAnalytics(filters: AnalyticsFilters, signal?: AbortSignal) {
  const query = makeQuery(filters);
  const response = await fetch(`/api/v1/analytics/dashboard${query ? `?${query}` : ""}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  const payload = (await response.json().catch(() => null)) as {
    data?: AnalyticsDashboard;
    error?: { code?: string; message?: string };
  } | null;
  if (!response.ok)
    throw new ApiError(
      response.status,
      payload?.error?.code ?? "ANALYTICS_REQUEST_FAILED",
      payload?.error?.message ?? "Analytics could not be loaded.",
    );
  if (!payload?.data)
    throw new ApiError(502, "ANALYTICS_RESPONSE_INVALID", "The analytics response was incomplete.");
  return payload.data;
}

export async function downloadAnalyticsReport(type: string, filters: AnalyticsFilters) {
  const query = makeQuery(filters);
  const response = await fetch(
    `/api/v1/analytics/reports/${encodeURIComponent(type)}.csv${query ? `?${query}` : ""}`,
    { credentials: "include", headers: { Accept: "text/csv" } },
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      response.status,
      payload?.error?.code ?? "REPORT_EXPORT_FAILED",
      payload?.error?.message ?? "The report could not be exported.",
    );
  }
  return response.blob();
}
