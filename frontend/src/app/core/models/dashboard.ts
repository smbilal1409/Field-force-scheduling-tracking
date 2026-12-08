/** Matches DashboardSummaryDto in backend/src/FieldForce.Core/Dtos/DashboardDtos.cs */
export interface DashboardSummary {
  date: string;
  totalToday: number;
  completedToday: number;
  failedToday: number;
  inProgress: number;
  overdue: number;
  unassigned: number;
  onDuty: number;
  staff: StaffProgress[];
  overdueJobs: OverdueJob[];
  unassignedJobs: UnassignedJob[];
  records: RecordCounts;
}

export interface StaffProgress {
  userId: number;
  fullName: string;
  isOnDuty: boolean;
  total: number;
  completed: number;
  failed: number;
  inProgress: number;
}

export interface OverdueJob {
  id: number;
  title: string;
  scheduledDate: string;
  windowEnd: string;
  status: string;
  assignedUserName: string | null;
  siteName: string;
}

export interface UnassignedJob {
  id: number;
  title: string;
  scheduledDate: string;
  windowStart: string;
  siteName: string;
}

export interface RecordCounts {
  fieldStaff: number;
  customers: number;
  sites: number;
}
