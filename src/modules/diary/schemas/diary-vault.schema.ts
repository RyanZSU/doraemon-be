import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types, type HydratedDocument } from 'mongoose';

/**
 * Per-user diary vault marker. `keyCheck*` is the client's encryption of a
 * fixed marker; it lets a client verify that an imported key matches the
 * existing server data. The server never sees the key itself.
 */
@Schema({ timestamps: true, collection: 'diary_vaults', versionKey: false })
export class DiaryVault {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, maxlength: 64 })
  keyCheckIv!: string;

  @Prop({ required: true, maxlength: 4096 })
  keyCheckPayload!: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type DiaryVaultDocument = HydratedDocument<DiaryVault>;

export const DiaryVaultSchema = SchemaFactory.createForClass(DiaryVault);

DiaryVaultSchema.index(
  { userId: 1 },
  { unique: true, name: 'diary_vault_user_unique' },
);