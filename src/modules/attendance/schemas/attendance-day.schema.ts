import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types, type HydratedDocument } from 'mongoose';
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
} from '../attendance.types.js';

/**
 * One explicit per-user, per-day attendance override. Days that follow the
 * weekday/weekend default are not stored at all, so the collection only grows
 * with real choices (office, holiday, leave, …).
 */
@Schema({ timestamps: true, collection: 'attendance_days', versionKey: false })
export class AttendanceDay {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  /** Local calendar day, `YYYY-MM-DD`. */
  @Prop({ required: true, maxlength: 10, trim: true })
  date!: string;

  @Prop({ required: true, type: String, enum: ATTENDANCE_STATUSES })
  status!: AttendanceStatus;

  createdAt!: Date;
  updatedAt!: Date;
}

export type AttendanceDayDocument = HydratedDocument<AttendanceDay>;

export const AttendanceDaySchema =
  SchemaFactory.createForClass(AttendanceDay);

AttendanceDaySchema.index(
  { userId: 1, date: 1 },
  { unique: true, name: 'user_date_unique' },
);