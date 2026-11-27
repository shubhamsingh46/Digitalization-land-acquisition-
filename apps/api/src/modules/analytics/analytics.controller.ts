import type { Request, Response } from "express";
import { ApiError } from "../../shared/api-error.js";
import { analyticsFilterSchema, reportTypeSchema } from "./analytics.schemas.js";
import { analyticsService, toCsv } from "./analytics.service.js";

function parsedFilters(query: Request["query"]) {
  return analyticsFilterSchema.parse(query);
}

export const analyticsController = {
  async dashboard(request: Request, response: Response) {
    response.setHeader("Cache-Control", "private, no-store");
    response.status(200).json({ data: await analyticsService.dashboard(parsedFilters(request.query)) });
  },
  async exportReport(request: Request, response: Response) {
    const reportType = reportTypeSchema.safeParse(request.params.reportType);
    if (!reportType.success)
      throw new ApiError(404, "REPORT_NOT_FOUND", "The requested report is not available.");
    const filters = parsedFilters(request.query);
    const report = await analyticsService.report(filters, reportType.data);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Data-Classification", report.dataClassification);
    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader("Content-Disposition", `attachment; filename="${reportType.data}-report.csv"`);
    response.status(200).send(`\uFEFF${toCsv(report.rows, report, report.columns)}`);
  },
};
