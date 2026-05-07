import {
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IsString, IsNotEmpty } from 'class-validator';
import { AppGateway } from '../gateway/app.gateway';

class EditMessageDto {
  @IsString()
  @IsNotEmpty()
  message: string;
}

function serializeMessage(m: any) {
  if (!m) return null;
  const obj = m.toObject ? m.toObject() : m;
  const sender = obj.senderId;
  return {
    _id: obj._id.toString(),
    chatId: obj.chatId?.toString(),
    senderId:
      sender && sender._id
        ? {
            _id: sender._id.toString(),
            email: sender.email,
            name: sender.name,
            nickname: sender.nickname,
            avatar: sender.avatar ?? null,
            isOnline: !!sender.isOnline,
            lastSeen: sender.lastSeen ?? null,
          }
        : sender?.toString(),
    text: obj.text,
    isRead: !!obj.isRead,
    isDeleted: !!obj.isDeleted,
    isEdited: !!obj.isEdited,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(
    private readonly messagesService: MessagesService,
    private readonly appGateway: AppGateway,
  ) {}

  @Post(':messageId')
  async editMessage(
    @Param('messageId') messageId: string,
    @Body() body: EditMessageDto,
    @Request() req,
  ) {
    const updated = await this.messagesService.editMessage(
      messageId,
      req.user.userId,
      body.message,
    );
    const populated = await updated.populate('senderId', '-password');
    const serialized = serializeMessage(populated);
    this.appGateway.emitMessageEdited(serialized!.chatId!, serialized);
    return serialized;
  }

  @Post(':messageId/delete')
  async deleteMessage(
    @Param('messageId') messageId: string,
    @Request() req,
  ) {
    const deleted = await this.messagesService.deleteMessage(
      messageId,
      req.user.userId,
    );
    this.appGateway.emitMessageDeleted(
      deleted.chatId.toString(),
      deleted._id.toString(),
    );
    return serializeMessage(deleted);
  }
}
