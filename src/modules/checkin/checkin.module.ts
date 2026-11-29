import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CheckinController } from './checkin.controller.js';
import { CheckinService } from './checkin.service.js';
import {
  CheckinBackup,
  CheckinBackupSchema,
} from './schemas/checkin-backup.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CheckinBackup.name, schema: CheckinBackupSchema },
    ]),
  ],
  controllers: [CheckinController],
  providers: [CheckinService],
})
export class CheckinModule {}