/**
 * The check-in payload is the Android client's local document verbatim. The
 * backend stores it as an opaque snapshot: the client is local-first and only
 * reads the cloud copy back when a device has no local data.
 */
export type CheckinPayload = Record<string, unknown>;

export interface CheckinBackupView {
  exists: boolean;
  data: CheckinPayload | null;
  updatedAt: string | null;
}

export interface SaveCheckinBackupResult {
  updatedAt: string;
}