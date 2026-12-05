/** Matches HealthResponse in backend/src/FieldForce.Api/Controllers/HealthController.cs */
export interface HealthResponse {
  status: 'Healthy' | 'Unhealthy';
  database: 'Up' | 'Down';
  version: string;
  serverTimeUtc: string;
}
