/** Matches the backend UserRole enum. */
export type UserRole = 'Admin' | 'Planner' | 'FieldStaff';

/** Matches UserDto in backend/src/FieldForce.Core/Dtos/UserDto.cs */
export interface User {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  phone: string | null;
  isActive: boolean;
  isOnDuty: boolean;
}

/** Matches LoginResponse in backend/src/FieldForce.Core/Dtos/AuthDtos.cs */
export interface LoginResponse {
  token: string;
  expiresAtUtc: string;
  user: User;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  Admin: 'Administrator',
  Planner: 'Planner',
  FieldStaff: 'Field staff',
};

export const OFFICE_ROLES: UserRole[] = ['Admin', 'Planner'];
