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
import { DiaryService } from './diary.service.js';
import type { DiaryOverviewView } from './diary.types.js';
import { BulkUpsertDiaryEntriesDto } from './dto/bulk-diary-entries.dto.js';
import { EncryptedBlobDto } from './dto/encrypted-blob.dto.js';

@ApiTags('diary')
@ApiBearerAuth()
@Controller('diary')
export class DiaryController {
  constructor(private readonly diaryService: DiaryService) {}

  @Get()
  @ApiOperation({
    summary: '获取加密日记全量数据（含密钥校验块）',
    description:
      '服务端只返回 AES-GCM 密文，无法解密。客户端用本地密钥解密后合并。',
  })
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DiaryOverviewView> {
    return this.diaryService.getOverview(user.userId);
  }

  @Put('vault')
  @ApiOperation({
    summary: '初始化日记密钥校验块',
    description:
      '每个用户只能初始化一次；已存在时返回 409，客户端应改为导入原有密钥。',
  })
  putVault(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EncryptedBlobDto,
  ): Promise<{ keyCheck: { iv: string; payload: string } }> {
    return this.diaryService.putVault(user.userId, dto);
  }

  @Put('entries')
  @ApiOperation({ summary: '批量上传加密日记（每批最多 20 条）' })
  bulkUpsert(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkUpsertDiaryEntriesDto,
  ): Promise<{ count: number }> {
    return this.diaryService.upsertEntries(user.userId, dto);
  }

  @Put('entries/:clientId')
  @ApiOperation({ summary: '上传或更新一条加密日记' })
  upsert(
    @CurrentUser() user: AuthenticatedUser,
    @Param('clientId') clientId: string,
    @Body() dto: EncryptedBlobDto,
  ): Promise<{ clientId: string }> {
    return this.diaryService.upsertEntry(user.userId, clientId, dto);
  }

  @Delete('entries/:clientId')
  @ApiOperation({ summary: '删除一条加密日记' })
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('clientId') clientId: string,
  ): Promise<{ deleted: boolean }> {
    return this.diaryService.deleteEntry(user.userId, clientId);
  }
}