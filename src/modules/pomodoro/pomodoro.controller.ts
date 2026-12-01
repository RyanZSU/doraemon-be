import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { PomodoroService } from './pomodoro.service.js';
import type {
  PomodoroBackupView,
  SavePomodoroBackupResult,
} from './pomodoro.types.js';
import { SavePomodoroBackupDto } from './dto/save-pomodoro-backup.dto.js';

@ApiTags('pomodoro')
@ApiBearerAuth()
@Controller('pomodoro')
export class PomodoroController {
  constructor(private readonly pomodoroService: PomodoroService) {}

  @Get()
  @ApiOperation({
    summary: '获取当前账号的番茄钟设置与专注记录备份',
    description:
      '只备份设置与已完成的专注记录；正在进行的倒计时保存在客户端本机，不上传。尚未备份时 exists 为 false。',
  })
  getBackup(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PomodoroBackupView> {
    return this.pomodoroService.getBackup(user.userId);
  }

  @Put()
  @ApiOperation({
    summary: '上传/覆盖当前账号的番茄钟备份',
    description:
      '整份快照（设置 + 专注记录）按 userId 保存，重复上传覆盖为最新内容。',
  })
  saveBackup(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SavePomodoroBackupDto,
  ): Promise<SavePomodoroBackupResult> {
    return this.pomodoroService.saveBackup(user.userId, dto);
  }
}