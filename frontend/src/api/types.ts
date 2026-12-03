export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'CATEGORY_NAME_TAKEN'
  | 'INVALID_PASSWORD'
  | 'INTERNAL_ERROR';

export type ErrorResponse = {
  error: { code: ErrorCode; message: string; fields?: Record<string, string> };
};

export type ScheduleStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';
export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export type UserSummary = { id: number; name: string };
export type SignupRequest = { email: string; password: string; name: string };
export type LoginRequest = { email: string; password: string };
export type LoginResponse = { accessToken: string; user: UserSummary };
export type TokenResponse = { accessToken: string };

export type User = { id: number; email: string; name: string; createdAt: string };
export type UpdateMeRequest = { name: string };
export type ChangePasswordRequest = { currentPassword: string; newPassword: string };
export type WithdrawRequest = { password: string };

export type Category = { id: number; name: string; isDefault: boolean };
export type CategoryNameRequest = { name: string };

export type ScheduleUpdateRequest = {
  title: string;
  description?: string | null;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  categoryId?: number | null;
};
export type RecurrenceInput = { frequency: Frequency; untilDate: string };
export type ScheduleCreateRequest = ScheduleUpdateRequest & { recurrence?: RecurrenceInput };
export type CompletionRequest = { isCompleted: boolean };

export type Schedule = {
  id: number;
  categoryId: number;
  seriesId: number | null;
  frequency: Frequency | null;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
};
export type ScheduleListItem = Schedule & { categoryName: string; status?: ScheduleStatus };
export type RecurringCreateResult = {
  seriesId: number;
  frequency: Frequency;
  untilDate: string;
  occurrenceCount: number;
  scheduleIds: number[];
};
export type ScheduleListParams = {
  now?: string;
  from?: string;
  to?: string;
  categoryId?: number | null;
  status?: ScheduleStatus | null;
};
