import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Chat, ChatDocument } from './schemas/chat.schema';
import { MessagesService } from '../messages/messages.service';

// Detect raw ObjectId vs populated User Document by presence of populated fields
function isPopulatedUser(p: any): boolean {
  return !!p && typeof p === 'object' && 'email' in p && 'name' in p;
}

function serializeUser(p: any): any {
  if (!p) return null;
  if (!isPopulatedUser(p)) {
    // Just an ObjectId/string ref
    return { _id: typeof p === 'string' ? p : p._id?.toString() ?? String(p) };
  }
  return {
    _id: p._id?.toString(),
    email: p.email,
    name: p.name,
    nickname: p.nickname,
    avatar: p.avatar ?? null,
    isOnline: !!p.isOnline,
    lastSeen: p.lastSeen ?? null,
  };
}

function serializeMessage(m: any): any {
  if (!m) return null;
  return {
    _id: m._id?.toString(),
    chatId: m.chatId?.toString(),
    senderId: isPopulatedUser(m.senderId)
      ? serializeUser(m.senderId)
      : m.senderId?.toString(),
    text: m.text,
    isRead: !!m.isRead,
    isDeleted: !!m.isDeleted,
    isEdited: !!m.isEdited,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

function serializeChat(chat: any, lastMessage: any, unreadCount: number): any {
  // Read fields directly from Mongoose Document — DO NOT call toObject()
  // because the schema's transform can collapse populated subdocs.
  return {
    _id: chat._id?.toString(),
    participants: (chat.participants || []).map(serializeUser),
    mutedBy: (chat.mutedBy || []).map((id: any) => id?.toString()),
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    lastMessage: lastMessage ? serializeMessage(lastMessage) : null,
    unreadCount,
  };
}

@Injectable()
export class ChatsService {
  constructor(
    @InjectModel(Chat.name) private chatModel: Model<ChatDocument>,
    private messagesService: MessagesService,
  ) {}

  async getUserChats(currentUserId: string): Promise<any[]> {
    const chats = await this.chatModel
      .find({ participants: new Types.ObjectId(currentUserId) })
      .populate('participants', '-password')
      .exec();

    const chatsWithMeta: any[] = await Promise.all(
      chats.map(async (chat) => {
        const chatIdStr = chat._id.toString();
        const lastMessage = await this.messagesService.getLastMessage(chatIdStr);
        const unreadCount = await this.messagesService.getUnreadCount(
          chatIdStr,
          currentUserId,
        );
        return serializeChat(chat, lastMessage, unreadCount);
      }),
    );

    chatsWithMeta.sort((a, b) => {
      const aTime = a.lastMessage
        ? new Date(a.lastMessage.createdAt).getTime()
        : new Date(a.createdAt).getTime();
      const bTime = b.lastMessage
        ? new Date(b.lastMessage.createdAt).getTime()
        : new Date(b.createdAt).getTime();
      return bTime - aTime;
    });

    return chatsWithMeta;
  }

  async createOrGetDirectChat(
    currentUserId: string,
    targetUserId: string,
  ): Promise<any> {
    const existing = await this.chatModel
      .findOne({
        participants: {
          $all: [
            new Types.ObjectId(currentUserId),
            new Types.ObjectId(targetUserId),
          ],
          $size: 2,
        },
      })
      .populate('participants', '-password')
      .exec();

    if (existing) {
      return serializeChat(existing, null, 0);
    }

    const chat = new this.chatModel({
      participants: [
        new Types.ObjectId(currentUserId),
        new Types.ObjectId(targetUserId),
      ],
    });
    await chat.save();
    const populated = await chat.populate('participants', '-password');
    return serializeChat(populated, null, 0);
  }

  async getChatById(chatId: string): Promise<ChatDocument> {
    const chat = await this.chatModel
      .findById(chatId)
      .populate('participants', '-password')
      .exec();
    if (!chat) {
      throw new NotFoundException('Chat not found');
    }
    return chat;
  }

  async getChatWithMessages(
    chatId: string,
    currentUserId: string,
    offset: number = 0,
  ): Promise<any> {
    const chat = await this.getChatById(chatId);

    const isParticipant = chat.participants.some(
      (p: any) => p._id.toString() === currentUserId,
    );
    if (!isParticipant) {
      throw new ForbiddenException('You are not a participant of this chat');
    }

    const { messages, total } = await this.messagesService.getMessagesByChatId(
      chatId,
      offset,
      30,
    );

    return {
      chat: serializeChat(chat, null, 0),
      messages: messages.map(serializeMessage),
      total,
      offset,
    };
  }

  async sendMessage(
    chatId: string,
    senderId: string,
    text: string,
  ): Promise<any> {
    const chat = await this.getChatById(chatId);

    const isParticipant = chat.participants.some(
      (p: any) => p._id.toString() === senderId,
    );
    if (!isParticipant) {
      throw new ForbiddenException('You are not a participant of this chat');
    }

    const message = await this.messagesService.createMessage(
      chatId,
      senderId,
      text,
    );
    const populated = await message.populate('senderId', '-password');
    return serializeMessage(populated);
  }

  async muteChat(chatId: string, userId: string): Promise<any> {
    const chat = await this.chatModel
      .findByIdAndUpdate(
        chatId,
        { $addToSet: { mutedBy: new Types.ObjectId(userId) } },
        { new: true },
      )
      .populate('participants', '-password')
      .exec();
    if (!chat) {
      throw new NotFoundException('Chat not found');
    }
    return serializeChat(chat, null, 0);
  }

  async unmuteChat(chatId: string, userId: string): Promise<any> {
    const chat = await this.chatModel
      .findByIdAndUpdate(
        chatId,
        { $pull: { mutedBy: new Types.ObjectId(userId) } },
        { new: true },
      )
      .populate('participants', '-password')
      .exec();
    if (!chat) {
      throw new NotFoundException('Chat not found');
    }
    return serializeChat(chat, null, 0);
  }

  async markAsRead(chatId: string, userId: string): Promise<{ success: boolean }> {
    await this.messagesService.markChatMessagesAsRead(chatId, userId);
    return { success: true };
  }
}
