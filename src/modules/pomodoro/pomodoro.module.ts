import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PomodoroController } from './pomodoro.controller.js';
import { PomodoroService } from './pomodoro.service.js';
import {
  PomodoroBackup,
  PomodoroBackupSchema,
} from './schemas/pomodoro-backup.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PomodoroBackup.name, schema: PomodoroBackupSchema },
    ]),
  ],
  controllers: [PomodoroController],
  providers: [PomodoroService],
})
export class PomodoroModule {}