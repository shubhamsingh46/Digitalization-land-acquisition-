import { ApiError } from "../../shared/api-error.js";
import type { PipelineStage } from "mongoose";
import { Compensation } from "../../models/compensation.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { Project } from "../../models/project.model.js";
import { WorkflowCase } from "../../models/workflow-case.model.js";
import type { AnalyticsFilters, ReportType } from "./analytics.schemas.js";

const REPORT_ROW_LIMIT = 5_000;
const MAX_DISTRICTS = 40;
const MAX_PROJECT_CHART_ROWS = 12;
const NON_ACTIVE_STATUSES = ["completed", "cancelled"];
const DAY_MS = 24 * 60 * 60 * 1000;

function projectMatch(filters: AnalyticsFilters, fieldPrefix = "") {
  const field = (name: string) => `${fieldPrefix}${name}`;
  const match: Record<string, unknown> = { [field("archivedAt")]: null };
  if (filters.state) match[field("state")] = filters.state;
  if (filters.district) match[field("district")] = filters.district;
  if (filters.projectType) match[field("projectType")] = filters.projectType;
  if (filters.projectStatus) match[field("projectStatus")] = filters.projectStatus;
  if (filters.fromDate || filters.toDate) {
    const startDate: Record<string, Date> = {};
    if (filters.fromDate) startDate.$gte = new Date(`${filters.fromDate}T00:00:00.000Z`);
    if (filters.toDate) startDate.$lte = new Date(`${filters.toDate}T23:59:59.999Z`);
    match[field("projectStartDate")] = startDate;
  }
  return match;
}

function projectLookup(match: Record<string, unknown>) {
  return [
    {
      $lookup: { from: Project.collection.name, localField: "projectId", foreignField: "_id", as: "project" },
    },
    { $unwind: "$project" },
    { $match: projectMatchFromLookup(match) },
  ];
}

function projectMatchFromLookup(match: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(match).map(([key, value]) => [`project.${key}`, value]));
}

function eventDateMatch(filters: AnalyticsFilters, field: string) {
  if (!filters.fromDate && !filters.toDate) return {};
  const range: Record<string, Date> = {};
  if (filters.fromDate) range.$gte = new Date(`${filters.fromDate}T00:00:00.000Z`);
  if (filters.toDate) range.$lte = new Date(`${filters.toDate}T23:59:59.999Z`);
  return { [field]: range };
}

function zeroOverview() {
  return {
    totalProjects: 0,
    activeProjects: 0,
    completedProjects: 0,
    delayedProjects: 0,
    totalLandRequiredAcres: 0,
    totalLandParcels: 0,
    landAcquiredAcres: 0,
    compensationAssessedInr: 0,
    compensationApprovedInr: 0,
    demoPaymentRecordedInr: 0,
    pendingApprovals: 0,
    rehabilitationProgressPercent: 0,
    rehabilitationCases: 0,
  };
}

function riskCategory(status: string, expectedDate: Date, now: Date) {
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  if (expectedDate < now) return "overdue";
  if (expectedDate <= new Date(now.getTime() + 30 * DAY_MS)) return "due_soon";
  return "on_schedule";
}

export function csvCell(value: unknown) {
  let text =
    value === null || value === undefined ? "" : value instanceof Date ? value.toISOString() : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv<T extends Record<string, unknown>>(
  rows: T[],
  metadata: { dataClassification: string; generatedAt: string },
  columns: string[],
) {
  const keys = ["dataClassification", "generatedAt", ...columns];
  return [
    keys.map(csvCell).join(","),
    ...rows.map((row) =>
      [metadata.dataClassification, metadata.generatedAt, ...columns.map((column) => row[column])]
        .map(csvCell)
        .join(","),
    ),
  ].join("\r\n");
}

export const analyticsService = {
  async filterOptions() {
    const [states, districts, projectTypes, projectStatuses] = await Promise.all([
      Project.distinct("state", { archivedAt: null }),
      Project.distinct("district", { archivedAt: null }),
      Project.distinct("projectType", { archivedAt: null }),
      Project.distinct("projectStatus", { archivedAt: null }),
    ]);
    return {
      states: states.sort(),
      districts: districts.sort(),
      projectTypes: projectTypes.sort(),
      projectStatuses: projectStatuses.sort(),
    };
  },

  async dashboard(filters: AnalyticsFilters) {
    const match = projectMatch(filters);
    const today = new Date();
    const nextMonth = new Date(today.getTime() + 30 * DAY_MS);
    const projectStage = projectLookup(match);

    const [
      projectRows,
      statusRows,
      districtRows,
      progressRows,
      monthlyProjectRows,
      parcelRows,
      compensationRows,
      compensationMonthly,
      pendingStageRows,
      pendingCompensationRows,
      rehabilitationRows,
      riskRows,
      options,
    ] = await Promise.all([
      Project.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            totalProjects: { $sum: 1 },
            activeProjects: { $sum: { $cond: [{ $eq: ["$projectStatus", "in_progress"] }, 1, 0] } },
            completedProjects: { $sum: { $cond: [{ $eq: ["$projectStatus", "completed"] }, 1, 0] } },
            delayedProjects: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $not: [{ $in: ["$projectStatus", NON_ACTIVE_STATUSES] }] },
                      { $lt: ["$expectedCompletionDate", today] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            totalLandRequiredAcres: { $sum: "$requiredLandAreaAcres" },
          },
        },
      ]),
      Project.aggregate([
        { $match: match },
        { $group: { _id: "$projectStatus", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Project.aggregate([
        { $match: match },
        { $group: { _id: "$district", projects: { $sum: 1 } } },
        { $sort: { projects: -1, _id: 1 } },
        { $limit: MAX_DISTRICTS },
      ]),
      Project.aggregate([
        { $match: match },
        {
          $lookup: {
            from: Parcel.collection.name,
            localField: "_id",
            foreignField: "projectId",
            as: "parcels",
          },
        },
        {
          $project: {
            _id: 0,
            projectIdentifier: 1,
            projectName: 1,
            district: 1,
            requiredLandAreaAcres: 1,
            acquiredLandAreaAcres: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: "$parcels",
                      as: "parcel",
                      cond: { $eq: ["$$parcel.acquisitionStatus", "acquired"] },
                    },
                  },
                  as: "parcel",
                  in: "$$parcel.landAreaAcres",
                },
              },
            },
          },
        },
        { $sort: { requiredLandAreaAcres: -1, projectIdentifier: 1 } },
        { $limit: MAX_PROJECT_CHART_ROWS },
      ]),
      Project.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$projectStartDate", timezone: "UTC" } },
            projects: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Parcel.aggregate([
        ...projectStage,
        {
          $group: {
            _id: null,
            totalLandParcels: { $sum: 1 },
            landAcquiredAcres: {
              $sum: { $cond: [{ $eq: ["$acquisitionStatus", "acquired"] }, "$landAreaAcres", 0] },
            },
          },
        },
      ]),
      Compensation.aggregate([
        ...projectLookup(match),
        {
          $group: {
            _id: null,
            compensationAssessedInr: { $sum: "$assessedAmount" },
            compensationApprovedInr: {
              $sum: { $cond: [{ $eq: ["$approvalStatus", "approved"] }, "$approvedAmount", 0] },
            },
            demoPaymentRecordedInr: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "demo_recorded"] }, "$approvedAmount", 0] },
            },
          },
        },
      ]),
      Compensation.aggregate([
        ...projectLookup(match),
        {
          $facet: {
            assessed: [
              { $match: eventDateMatch(filters, "createdAt") },
              {
                $group: {
                  _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } },
                  amount: { $sum: "$assessedAmount" },
                },
              },
            ],
            demoRecorded: [
              { $match: { paymentStatus: "demo_recorded", ...eventDateMatch(filters, "paymentDate") } },
              {
                $group: {
                  _id: { $dateToString: { format: "%Y-%m", date: "$paymentDate", timezone: "UTC" } },
                  amount: { $sum: "$approvedAmount" },
                },
              },
            ],
          },
        },
      ]),
      WorkflowCase.aggregate([
        ...projectLookup(match),
        { $unwind: "$stages" },
        { $match: { "stages.status": "pending" } },
        { $count: "count" },
      ]),
      Compensation.aggregate([
        ...projectLookup(match),
        { $match: { approvalStatus: "submitted" } },
        { $count: "count" },
      ]),
      WorkflowCase.aggregate([
        ...projectLookup(match),
        { $unwind: "$stages" },
        {
          $match: {
            "stages.key": "rehabilitation_resettlement",
            "stages.status": { $in: ["pending", "approved", "rejected"] },
          },
        },
        {
          $group: {
            _id: null,
            cases: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ["$stages.status", "approved"] }, 1, 0] } },
          },
        },
      ]),
      Project.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            overdue: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $not: [{ $in: ["$projectStatus", NON_ACTIVE_STATUSES] }] },
                      { $lt: ["$expectedCompletionDate", today] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            dueSoon: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $not: [{ $in: ["$projectStatus", NON_ACTIVE_STATUSES] }] },
                      { $gte: ["$expectedCompletionDate", today] },
                      { $lte: ["$expectedCompletionDate", nextMonth] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            onSchedule: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $not: [{ $in: ["$projectStatus", NON_ACTIVE_STATUSES] }] },
                      { $gt: ["$expectedCompletionDate", nextMonth] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            completed: { $sum: { $cond: [{ $eq: ["$projectStatus", "completed"] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ["$projectStatus", "cancelled"] }, 1, 0] } },
          },
        },
      ]),
      this.filterOptions(),
    ]);

    const compensationTrendByMonth = new Map<
      string,
      { month: string; assessedInr: number; demoPaymentRecordedInr: number }
    >();
    for (const item of compensationMonthly[0]?.assessed ?? []) {
      compensationTrendByMonth.set(item._id, {
        month: item._id,
        assessedInr: item.amount,
        demoPaymentRecordedInr: 0,
      });
    }
    for (const item of compensationMonthly[0]?.demoRecorded ?? []) {
      const row = compensationTrendByMonth.get(item._id) ?? {
        month: item._id,
        assessedInr: 0,
        demoPaymentRecordedInr: 0,
      };
      row.demoPaymentRecordedInr = item.amount;
      compensationTrendByMonth.set(item._id, row);
    }

    const overview = {
      ...zeroOverview(),
      ...(projectRows[0] ?? {}),
      ...(parcelRows[0] ?? {}),
      ...(compensationRows[0] ?? {}),
    };
    overview.pendingApprovals = (pendingStageRows[0]?.count ?? 0) + (pendingCompensationRows[0]?.count ?? 0);
    overview.rehabilitationCases = rehabilitationRows[0]?.cases ?? 0;
    overview.rehabilitationProgressPercent = overview.rehabilitationCases
      ? Math.round((rehabilitationRows[0].completed / overview.rehabilitationCases) * 100)
      : 0;

    return {
      dataClassification: "DEMO",
      generatedAt: new Date().toISOString(),
      filters,
      filterOptions: options,
      metrics: overview,
      projectStatus: statusRows.map((row) => ({ status: row._id, count: row.count })),
      acquisitionProgress: progressRows,
      districtDistribution: districtRows.map((row) => ({ district: row._id, projects: row.projects })),
      monthlyProjects: monthlyProjectRows.map((row) => ({ month: row._id, projects: row.projects })),
      monthlyCompensation: [...compensationTrendByMonth.values()].sort((a, b) =>
        a.month.localeCompare(b.month),
      ),
      scheduleRisk: [
        { category: "Overdue", count: riskRows[0]?.overdue ?? 0 },
        { category: "Due within 30 days", count: riskRows[0]?.dueSoon ?? 0 },
        { category: "On schedule", count: riskRows[0]?.onSchedule ?? 0 },
        { category: "Completed", count: riskRows[0]?.completed ?? 0 },
        { category: "Cancelled", count: riskRows[0]?.cancelled ?? 0 },
      ],
      notes: {
        compensation: "Demo payment entries are synthetic records and do not confirm a bank transfer.",
        rehabilitation: overview.rehabilitationCases
          ? "Progress reflects approval of the illustrative rehabilitation and resettlement workflow stage, not household outcome completion."
          : "No rehabilitation workflow stages are configured for the selected projects.",
        scheduleRisk:
          "Schedule indicator uses project expected completion dates; it is not an AI prediction or legal assessment.",
        dateFilter:
          "Project filters use project start date. Compensation trend uses assessment creation and demo payment dates.",
      },
    };
  },

  async report(filters: AnalyticsFilters, reportType: ReportType) {
    const match = projectMatch(filters);
    const commonProjectFields = {
      projectIdentifier: 1,
      projectName: 1,
      projectType: 1,
      state: 1,
      district: 1,
      currentAcquisitionStage: 1,
      projectStatus: 1,
      projectStartDate: 1,
      expectedCompletionDate: 1,
      requiredLandAreaAcres: 1,
    };
    let rows: Record<string, unknown>[];

    if (reportType === "compensation") {
      rows = await Compensation.aggregate([
        ...projectLookup(match),
        {
          $group: {
            _id: {
              projectIdentifier: "$project.projectIdentifier",
              projectName: "$project.projectName",
              district: "$project.district",
            },
            assessmentRecords: { $sum: 1 },
            assessedInr: { $sum: "$assessedAmount" },
            approvedInr: {
              $sum: { $cond: [{ $eq: ["$approvalStatus", "approved"] }, "$approvedAmount", 0] },
            },
            demoPaymentRecordedInr: {
              $sum: { $cond: [{ $eq: ["$paymentStatus", "demo_recorded"] }, "$approvedAmount", 0] },
            },
            submittedAssessments: { $sum: { $cond: [{ $eq: ["$approvalStatus", "submitted"] }, 1, 0] } },
          },
        },
        { $sort: { "_id.district": 1, "_id.projectIdentifier": 1 } },
        { $limit: REPORT_ROW_LIMIT + 1 },
        {
          $project: {
            _id: 0,
            projectIdentifier: "$_id.projectIdentifier",
            projectName: "$_id.projectName",
            district: "$_id.district",
            assessmentRecords: 1,
            assessedInr: 1,
            approvedInr: 1,
            demoPaymentRecordedInr: 1,
            submittedAssessments: 1,
          },
        },
      ]);
    } else if (reportType === "districts") {
      rows = await Project.aggregate([
        { $match: match },
        {
          $lookup: {
            from: Parcel.collection.name,
            localField: "_id",
            foreignField: "projectId",
            as: "parcels",
          },
        },
        {
          $group: {
            _id: "$district",
            projects: { $sum: 1 },
            requiredLandAcres: { $sum: "$requiredLandAreaAcres" },
            acquiredLandAcres: {
              $sum: {
                $sum: {
                  $map: {
                    input: {
                      $filter: {
                        input: "$parcels",
                        as: "parcel",
                        cond: { $eq: ["$$parcel.acquisitionStatus", "acquired"] },
                      },
                    },
                    as: "parcel",
                    in: "$$parcel.landAreaAcres",
                  },
                },
              },
            },
            overdueProjects: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $not: [{ $in: ["$projectStatus", NON_ACTIVE_STATUSES] }] },
                      { $lt: ["$expectedCompletionDate", new Date()] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
        { $sort: { projects: -1, _id: 1 } },
        { $limit: REPORT_ROW_LIMIT + 1 },
        {
          $project: {
            _id: 0,
            district: "$_id",
            projects: 1,
            requiredLandAcres: 1,
            acquiredLandAcres: 1,
            overdueProjects: 1,
          },
        },
      ]);
    } else {
      const pipeline: PipelineStage[] = [
        { $match: match },
        {
          $lookup: {
            from: Parcel.collection.name,
            localField: "_id",
            foreignField: "projectId",
            as: "parcels",
          },
        },
        {
          $project: {
            ...commonProjectFields,
            acquiredLandAcres: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: "$parcels",
                      as: "parcel",
                      cond: { $eq: ["$$parcel.acquisitionStatus", "acquired"] },
                    },
                  },
                  as: "parcel",
                  in: "$$parcel.landAreaAcres",
                },
              },
            },
            daysPastExpectedCompletion: {
              $cond: [
                {
                  $and: [
                    { $not: [{ $in: ["$projectStatus", NON_ACTIVE_STATUSES] }] },
                    { $lt: ["$expectedCompletionDate", new Date()] },
                  ],
                },
                { $dateDiff: { startDate: "$expectedCompletionDate", endDate: new Date(), unit: "day" } },
                0,
              ],
            },
          },
        },
        { $sort: { district: 1, projectIdentifier: 1 } },
        { $limit: REPORT_ROW_LIMIT + 1 },
      ];
      rows = await Project.aggregate(pipeline);
      if (reportType === "delay-risk") {
        rows = rows.map((row) => ({
          projectIdentifier: row.projectIdentifier,
          projectName: row.projectName,
          district: row.district,
          projectStatus: row.projectStatus,
          expectedCompletionDate: row.expectedCompletionDate,
          scheduleRisk: riskCategory(
            String(row.projectStatus),
            new Date(row.expectedCompletionDate as Date),
            new Date(),
          ),
          daysPastExpectedCompletion: row.daysPastExpectedCompletion,
          assessment: "Date-based schedule indicator; not an AI prediction.",
        }));
      }
    }

    if (rows.length > REPORT_ROW_LIMIT) {
      throw new ApiError(
        413,
        "REPORT_TOO_LARGE",
        `This report exceeds ${REPORT_ROW_LIMIT} rows. Apply filters and export again.`,
      );
    }
    const columnsByType: Record<ReportType, string[]> = {
      projects: [
        "projectIdentifier",
        "projectName",
        "projectType",
        "state",
        "district",
        "currentAcquisitionStage",
        "projectStatus",
        "projectStartDate",
        "expectedCompletionDate",
        "requiredLandAreaAcres",
        "acquiredLandAcres",
      ],
      compensation: [
        "projectIdentifier",
        "projectName",
        "district",
        "assessmentRecords",
        "assessedInr",
        "approvedInr",
        "demoPaymentRecordedInr",
        "submittedAssessments",
      ],
      districts: ["district", "projects", "requiredLandAcres", "acquiredLandAcres", "overdueProjects"],
      "delay-risk": [
        "projectIdentifier",
        "projectName",
        "district",
        "projectStatus",
        "expectedCompletionDate",
        "scheduleRisk",
        "daysPastExpectedCompletion",
        "assessment",
      ],
    };
    return {
      dataClassification: "DEMO",
      generatedAt: new Date().toISOString(),
      rows,
      columns: columnsByType[reportType],
    };
  },
};

export { REPORT_ROW_LIMIT, projectMatch };
