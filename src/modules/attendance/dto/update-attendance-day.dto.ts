import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
} from '../attendance.types.js';

export class UpdateAttendanceDayDto {
  @ApiProperty({
    description:
      '当天状态；半天请假需指定另一半天在办公室（leave_half_office）还是居家（leave_half_home）',
    enum: ATTENDANCE_STATUSES,
    example: 'office',
  })
  @IsIn([...ATTENDANCE_STATUSES])
  status!: AttendanceStatus;
}