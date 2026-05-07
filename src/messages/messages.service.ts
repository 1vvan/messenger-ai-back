import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Message, MessageDocument } from './schemas/message.schema';

@Injectable()
export class MessagesService {
  constructor(
    @InjectModel(Message.name) private messageModel: Model<MessageDocument>,
  ) {}

  async createMessage(
    chatId: string,
    senderId: string,
    text: string,
  ): Promise<MessageDocument> {
    const message = new this.messageModel({
      chatId: new Types.ObjectId(chatId),
      senderId: new Types.ObjectId(senderId),
      text,
    });
    return message.save();
  }

  async getMessagesByChatId(
    chatId: string,
    offset: number = 0,
    limit: number = 30,
  ): Promise<{ messages: MessageDocument[]; total: number }> {
    const total = await this.messageModel
      .countDocuments({ chatId: new Types.ObjectId(chatId) })
      .exec();

    const messages = await this.messageModel
      .find({ chatId: new Types.ObjectId(chatId) })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .populate('senderId', '-password')
      .exec();

    return { messages: messages.reverse(), total };
  }

  async editMessage(
    messageId: string,
    userId: string,
    text: string,
  ): Promise<MessageDocument> {
    const message = await this.messageModel.findById(messageId).exec();
    if (!message) {
      throw new NotFoundException('Message not found');
    }
    if (message.senderId.toString() !== userId) {
      throw new ForbiddenException('You can only edit your own messages');
    }
    message.text = text;
    message.isEdited = true;
    return message.save();
  }

  async deleteMessage(
    messageId: string,
    userId: string,
  ): Promise<MessageDocument> {
    const message = await this.messageModel.findById(messageId).exec();
    if (!message) {
      throw new NotFoundException('Message not found');
    }
    if (message.senderId.toString() !== userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }
    message.isDeleted = true;
    return message.save();
  }

  async markChatMessagesAsRead(
    chatId: string,
    currentUserId: string,
  ): Promise<void> {
    await this.messageModel
      .updateMany(
        {
          chatId: new Types.ObjectId(chatId),
          senderId: { $ne: new Types.ObjectId(currentUserId) },
          isRead: false,
        },
        { $set: { isRead: true } },
      )
      .exec();
  }

  async getLastMessage(chatId: string): Promise<MessageDocument | null> {
    return this.messageModel
      .findOne({ chatId: new Types.ObjectId(chatId) })
      .sort({ createdAt: -1 })
      .populate('senderId', '-password')
      .exec();
  }

  async getUnreadCount(chatId: string, currentUserId: string): Promise<number> {
    return this.messageModel
      .countDocuments({
        chatId: new Types.ObjectId(chatId),
        senderId: { $ne: new Types.ObjectId(currentUserId) },
        isRead: false,
      })
      .exec();
  }
}
