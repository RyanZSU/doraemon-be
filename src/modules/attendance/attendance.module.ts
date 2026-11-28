import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import {
  AttendanceDay,
  AttendanceDaySchema,
} from './schemas/attendance-day.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AttendanceDay.name, schema: AttendanceDaySchema },
    ]),
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService],
})
export class AttendanceModule {}