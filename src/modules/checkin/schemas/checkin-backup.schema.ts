import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types, type HydratedDocument } from 'mongoose';

/**
 * One cloud backup document per user. The nested `data` object is the client's
 * local-first snapshot; the server does not interpret it beyond basic shape
 * checks, so the client can evolve its own fields without a migration.
 */
@Schema({ timestamps: true, collection: 'checkin_backups', versionKey: false })
export class CheckinBackup {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  data!: Record<string, unknown>;

  @Prop({ required: true, default: 0 })
  clientExportedAt!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export type CheckinBackupDocument = HydratedDocument<CheckinBackup>;

export const CheckinBackupSchema = SchemaFactory.createForClass(CheckinBackup);

CheckinBackupSchema.index(
  { userId: 1 },
  { unique: true, name: 'checkin_backup_user_unique' },
);