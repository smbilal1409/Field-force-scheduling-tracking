/** Matches backend/src/FieldForce.Core/Dtos/JobDtos.cs */
export type JobStatus = 'Created' | 'Assigned' | 'Started' | 'Completed' | 'Failed';
export type JobPriority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type JobAction = 'Assign' | 'Unassign' | 'Start' | 'Complete' | 'Fail';

export interface JobSite {
  id: number;
  name: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  accessNotes: string | null;
  customerId: number;
  customerName: string;
  contactName: string | null;
  contactPhone: string | null;
}

export interface Job {
  id: number;
  title: string;
  description: string | null;
  scheduledDate: string;  // "2026-12-07"
  windowStart: string;    // "09:00:00"
  windowEnd: string;
  priority: JobPriority;
  status: JobStatus;
  assignedUserId: number | null;
  assignedUserName: string | null;
  failureReason: string | null;
  startedAt: string | null;
  completedAt: string | null;
  hasReport: boolean;
  isOverdue: boolean;
  rowVersion: number;
  allowedActions: JobAction[];
  site: JobSite;
}

export interface JobHistoryEntry {
  id: number;
  oldStatus: JobStatus | null;
  newStatus: JobStatus;
  changedBy: number;
  changedByName: string;
  changedAt: string;
  reason: string | null;
}

export interface JobQuery {
  from?: string | null;
  to?: string | null;
  status?: JobStatus[];
  assignedUserId?: number | null;
  unassigned?: boolean | null;
  overdue?: boolean | null;
  search?: string | null;
  page?: number;
  pageSize?: number;
}

export interface SaveJobRequest {
  title: string;
  description: string | null;
  siteId: number;
  scheduledDate: string;
  windowStart: string;
  windowEnd: string;
  priority: JobPriority;
}

export const STATUS_LABELS: Record<JobStatus, string> = {
  Created: 'Unassigned', Assigned: 'Assigned', Started: 'In progress', Completed: 'Completed', Failed: 'Failed',
};
export const STATUS_ICONS: Record<JobStatus, string> = {
  Created: 'inbox', Assigned: 'person', Started: 'play_circle', Completed: 'check_circle', Failed: 'cancel',
};
export const PRIORITIES: JobPriority[] = ['Urgent', 'High', 'Normal', 'Low'];

/** Matches JobReportDto in backend/src/FieldForce.Core/Dtos/ReportDtos.cs */
export interface JobReport {
  id: number;
  jobId: number;
  notes: string | null;
  signedByName: string | null;
  signatureUrl: string;
  submittedBy: number;
  submittedByName: string;
  submittedAt: string;
  photos: { id: number; url: string; contentType: string; sizeBytes: number }[];
}

export interface SubmitReportResult {
  report: JobReport;
  job: Job;
}
