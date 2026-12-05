/** Matches PagedResult<T> in backend/src/FieldForce.Core/Dtos/PagedResult.cs */
export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
