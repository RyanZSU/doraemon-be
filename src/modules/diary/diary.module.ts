import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DiaryController } from './diary.controller.js';
import { DiaryService } from './diary.service.js';
import {
  DiaryEntry,
  DiaryEntrySchema,
} from './schemas/diary-entry.schema.js';
import {
  DiaryVault,
  DiaryVaultSchema,
} from './schemas/diary-vault.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DiaryEntry.name, schema: DiaryEntrySchema },
      { name: DiaryVault.name, schema: DiaryVaultSchema },
    ]),
  ],
  controllers: [DiaryController],
  providers: [DiaryService],
})
export class DiaryModule {}