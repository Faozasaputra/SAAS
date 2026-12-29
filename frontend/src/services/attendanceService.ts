import { api, downloadApiFile } from '@/services/apiClient';
import type { MessageResult } from '@/types/api';
import type {
  AttendanceStatus,
  ExportFormat,
  Meeting,
  MeetingAttendanceSheet,
  MeetingStatus,
  PresenceRow,
} from '@/types/domain';

export interface AttendanceRecapParams {
  class_id?: number;
  risk_only?: boolean;
}

export interface MeetingUpsertPayload {
  number: number;
  date: string;
  topic?: string | null;
  description?: string | null;
  status: MeetingStatus;
}

export interface SaveMeetingRecordsPayload {
  items: Array<{
    enrollment_id: number;
    status: AttendanceStatus;
    note?: string | null;
    arrived_at?: string | null;
  }>;
}

export interface SaveMeetingRecordsResult {
  saved: number;
  alerts: {
    created: number;
    escalated: number;
    repeated: number;
    suppressed: number;
    resolved: number;
  };
}

export const attendanceService = {
  getRecap(params?: AttendanceRecapParams): Promise<PresenceRow[]> {
    return api.get<PresenceRow[]>('/attendance', params);
  },

  listClassMeetings(classId: number): Promise<Meeting[]> {
    return api.get<Meeting[]>(`/attendance/classes/${classId}/meetings`);
  },

  createMeeting(classId: number, payload: MeetingUpsertPayload): Promise<Meeting> {
    return api.post<Meeting>(`/attendance/classes/${classId}/meetings`, payload);
  },

  updateMeeting(meetingId: number, payload: MeetingUpsertPayload): Promise<Meeting> {
    return api.put<Meeting>(`/attendance/meetings/${meetingId}`, payload);
  },

  removeMeeting(meetingId: number): Promise<MessageResult> {
    return api.delete<MessageResult>(`/attendance/meetings/${meetingId}`);
  },

  getMeetingSheet(meetingId: number): Promise<MeetingAttendanceSheet> {
    return api.get<MeetingAttendanceSheet>(`/attendance/meetings/${meetingId}`);
  },

  saveMeetingRecords(
    meetingId: number,
    payload: SaveMeetingRecordsPayload,
  ): Promise<SaveMeetingRecordsResult> {
    return api.put<SaveMeetingRecordsResult>(`/attendance/meetings/${meetingId}/records`, payload);
  },

  exportMeetingSheet(meetingId: number, format: ExportFormat): Promise<string> {
    return downloadApiFile(
      `/attendance/meetings/${meetingId}/export`,
      { format },
      `daftar-hadir-${meetingId}.${format}`,
    );
  },
};
