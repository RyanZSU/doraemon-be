/**
 * The Pomodoro payload is the Android client's settings + completed focus
 * sessions. The backend stores it as an opaque snapshot; the active countdown
 * stays device-local and is never uploaded.
 */
export type PomodoroPayload = Record<string, unknown>;

export interface PomodoroBackupView {
  exists: boolean;
  data: PomodoroPayload | null;
  updatedAt: string | null;
}

export interface SavePomodoroBackupResult {
  updatedAt: string;
}