export type AnalyticsFilters = {
  state: string;
  district: string;
  projectType: string;
  projectStatus: string;
  fromDate: string;
  toDate: string;
};

export type AnalyticsDashboard = {
  dataClassification: "DEMO";
  generatedAt: string;
  filters: Partial<AnalyticsFilters>;
  filterOptions: {
    states: string[];
    districts: string[];
    projectTypes: string[];
    projectStatuses: string[];
  };
  metrics: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    delayedProjects: number;
    totalLandRequiredAcres: number;
    totalLandParcels: number;
    landAcquiredAcres: number;
    compensationAssessedInr: number;
    compensationApprovedInr: number;
    demoPaymentRecordedInr: number;
    pendingApprovals: number;
    rehabilitationProgressPercent: number;
    rehabilitationCases: number;
  };
  projectStatus: { status: string; count: number }[];
  acquisitionProgress: {
    projectIdentifier: string;
    projectName: string;
    district: string;
    requiredLandAreaAcres: number;
    acquiredLandAreaAcres: number;
  }[];
  districtDistribution: { district: string; projects: number }[];
  monthlyProjects: { month: string; projects: number }[];
  monthlyCompensation: { month: string; assessedInr: number; demoPaymentRecordedInr: number }[];
  scheduleRisk: { category: string; count: number }[];
  notes: {
    compensation: string;
    rehabilitation: string;
    scheduleRisk: string;
    dateFilter: string;
  };
};
