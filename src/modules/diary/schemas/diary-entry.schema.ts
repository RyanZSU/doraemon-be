import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types, type HydratedDocument } from 'mongoose';

/**
 * One encrypted diary entry. The client generates `clientId` (UUID) so entries
 * can be upserted and reconciled without the server understanding the payload.
 */
@Schema({ timestamps: true, collection: 'diary_entries', versionKey: false })
export class DiaryEntry {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 64 })
  clientId!: string;

  /** Base64 AES-GCM IV. */
  @Prop({ required: true, maxlength: 64 })
  iv!: string;

  /** Base64 AES-GCM ciphertext (includes the auth tag). */
  @Prop({ required: true, maxlength: 2_000_000 })
  payload!: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type DiaryEntryDocument = HydratedDocument<DiaryEntry>;

export const DiaryEntrySchema = SchemaFactory.createForClass(DiaryEntry);

DiaryEntrySchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, name: 'diary_user_client_unique' },
);