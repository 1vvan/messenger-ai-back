import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ChatsService } from './chats.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IsString, IsNotEmpty } from 'class-validator';
import { AppGateway } from '../gateway/app.gateway';

class CreateChatDto {
  @IsString()
  @IsNotEmpty()
  userId: string;
}

class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  message: string;
}

@Controller('chats')
@UseGuards(JwtAuthGuard)
export class ChatsController {
  constructor(
    private readonly chatsService: ChatsService,
    private readonly appGateway: AppGateway,
  ) {}

  @Get()
  async getUserChats(@Request() req) {
    return this.chatsService.getUserChats(req.user.userId);
  }

  @Post()
  async createChat(@Body() dto: CreateChatDto, @Request() req) {
    return this.chatsService.createOrGetDirectChat(req.user.userId, dto.userId);
  }

  @Get(':chatId')
  async getChat(
    @Param('chatId') chatId: string,
    @Query('offset') offset: string,
    @Request() req,
  ) {
    const offsetNum = parseInt(offset || '0', 10);
    return this.chatsService.getChatWithMessages(
      chatId,
      req.user.userId,
      offsetNum,
    );
  }

  @Post(':chatId')
  async sendMessage(
    @Param('chatId') chatId: string,
    @Body() body: SendMessageDto,
    @Request() req,
  ) {
    const message = await this.chatsService.sendMessage(
      chatId,
      req.user.userId,
      body.message,
    );
    this.appGateway.emitNewMessage(chatId, message);
    return message;
  }

  @Post(':chatId/mute')
  @HttpCode(HttpStatus.OK)
  async muteChat(@Param('chatId') chatId: string, @Request() req) {
    return this.chatsService.muteChat(chatId, req.user.userId);
  }

  @Post(':chatId/unmute')
  @HttpCode(HttpStatus.OK)
  async unmuteChat(@Param('chatId') chatId: string, @Request() req) {
    return this.chatsService.unmuteChat(chatId, req.user.userId);
  }

  @Post(':chatId/mark-as-read')
  @HttpCode(HttpStatus.OK)
  async markAsRead(@Param('chatId') chatId: string, @Request() req) {
    return this.chatsService.markAsRead(chatId, req.user.userId);
  }
}
