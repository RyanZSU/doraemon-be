import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types, type HydratedDocument } from 'mongoose';

/**
 * One cloud backup document per user. The nested `data` object is the client's
 * settings + completed focus sessions; the server does not interpret it beyond
 * basic shape checks, so the client can evolve its own fields without a
 * migration.
 */
@Schema({ timestamps: true, collection: 'pomodoro_backups', versionKey: false })
export class PomodoroBackup {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  data!: Record<string, unknown>;

  @Prop({ required: true, default: 0 })
  clientExportedAt!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export type PomodoroBackupDocument = HydratedDocument<PomodoroBackup>;

export const PomodoroBackupSchema =
  SchemaFactory.createForClass(PomodoroBackup);

PomodoroBackupSchema.index(
  { userId: 1 },
  { unique: true, name: 'pomodoro_backup_user_unique' },
);