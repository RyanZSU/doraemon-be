import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { AttendanceService } from './attendance.service.js';
import type { AttendanceMonthView } from './attendance.types.js';
import { UpdateAttendanceDayDto } from './dto/update-attendance-day.dto.js';

@ApiTags('attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get(':month')
  @ApiOperation({
    summary: '获取某月的办公室出勤日历与统计',
    description:
      'month 形如 2026-11。未标记的工作日默认为居家办公，周末默认为假期；返回每一天的有效状态和整月统计。',
  })
  getMonth(
    @CurrentUser() user: AuthenticatedUser,
    @Param('month') month: string,
  ): Promise<AttendanceMonthView> {
    return this.attendanceService.getMonth(user.userId, month);
  }

  @Put(':date')
  @ApiOperation({
    summary: '设置某天的出勤状态',
    description:
      'date 形如 2026-11-29。选择与默认值相同的状态会清除手动标记；返回更新后的整月日历和统计。',
  })
  setDay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('date') date: string,
    @Body() dto: UpdateAttendanceDayDto,
  ): Promise<AttendanceMonthView> {
    return this.attendanceService.setDay(user.userId, date, dto.status);
  }

  @Delete(':date')
  @ApiOperation({
    summary: '清除某天的手动标记（恢复默认）',
    description: '工作日恢复为居家办公，周末恢复为假期。返回更新后的整月日历和统计。',
  })
  resetDay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('date') date: string,
  ): Promise<AttendanceMonthView> {
    return this.attendanceService.resetDay(user.userId, date);
  }
}