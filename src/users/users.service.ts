import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument } from './schemas/user.schema';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async findById(id: string): Promise<UserDocument> {
    const user = await this.userModel.findById(id).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase() }).exec();
  }

  async create(data: {
    email: string;
    password: string;
    name: string;
    nickname: string;
  }): Promise<UserDocument> {
    const user = new this.userModel({
      ...data,
      email: data.email.toLowerCase(),
    });
    return user.save();
  }

  async searchUsers(searchText: string, currentUserId: string): Promise<UserDocument[]> {
    const regex = new RegExp(searchText, 'i');
    return this.userModel
      .find({
        _id: { $ne: currentUserId },
        $or: [{ name: regex }, { nickname: regex }, { email: regex }],
      })
      .select('-password')
      .limit(20)
      .exec();
  }

  async updateUser(id: string, dto: UpdateUserDto): Promise<UserDocument> {
    // If nickname provided, ensure it's unique (excluding current user)
    if (dto.nickname) {
      const existing = await this.userModel
        .findOne({ nickname: dto.nickname, _id: { $ne: id } })
        .exec();
      if (existing) {
        throw new BadRequestException('Nickname already taken');
      }
    }
    const user = await this.userModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .select('-password')
      .exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ success: boolean }> {
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters');
    }
    const user = await this.userModel.findById(userId).exec();
    if (!user) throw new NotFoundException('User not found');

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) throw new UnauthorizedException('Current password is incorrect');

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    return { success: true };
  }

  async setOnlineStatus(id: string, isOnline: boolean): Promise<void> {
    const update: any = { isOnline };
    if (!isOnline) {
      update.lastSeen = new Date();
    }
    await this.userModel.findByIdAndUpdate(id, { $set: update }).exec();
  }
}
