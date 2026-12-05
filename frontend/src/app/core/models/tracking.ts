/** Matches backend/src/FieldForce.Core/Dtos/TrackingDtos.cs */
export interface DutyStatus {
  isOnDuty: boolean;
  since: string | null;
  canGoOnDuty: boolean;
  reason: string | null;
  workStart: string;
  workEnd: string;
}

export interface LocationPing {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  recordedAt: string; // ISO UTC
}

export interface CurrentPosition {
  userId: number;
  fullName: string;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  recordedAt: string | null;
  onDutySince: string;
  jobId: number | null;
  jobTitle: string | null;
  jobStatus: string | null;
  siteName: string | null;
  isStale: boolean;
}

export interface TrailPoint {
  latitude: number;
  longitude: number;
  recordedAt: string;
}
