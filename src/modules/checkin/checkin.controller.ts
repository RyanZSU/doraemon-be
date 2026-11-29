import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { CheckinService } from './checkin.service.js';
import type {
  CheckinBackupView,
  SaveCheckinBackupResult,
} from './checkin.types.js';
import { SaveCheckinBackupDto } from './dto/save-checkin-backup.dto.js';

@ApiTags('checkin')
@ApiBearerAuth()
@Controller('checkin')
export class CheckinController {
  constructor(private readonly checkinService: CheckinService) {}

  @Get()
  @ApiOperation({
    summary: '获取当前账号的打卡数据备份',
    description:
      '打卡数据以本地为准；该接口只在换机或重装后用于恢复。尚未备份时 exists 为 false。',
  })
  getBackup(@CurrentUser() user: AuthenticatedUser): Promise<CheckinBackupView> {
    return this.checkinService.getBackup(user.userId);
  }

  @Put()
  @ApiOperation({
    summary: '上传/覆盖当前账号的打卡数据备份',
    description:
      '整份账号快照（小朋友、任务、打卡、积分流水、兑换记录、兑换规则）按 userId 保存，重复上传覆盖为最新内容。',
  })
  saveBackup(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SaveCheckinBackupDto,
  ): Promise<SaveCheckinBackupResult> {
    return this.checkinService.saveBackup(user.userId, dto);
  }
}