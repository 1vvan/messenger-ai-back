import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { IsString, IsNotEmpty, MinLength } from 'class-validator';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SearchUsersDto } from './dto/search-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';

class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @IsString()
  @MinLength(6)
  newPassword: string;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('user')
  async getCurrentUser(@Request() req) {
    const user = await this.usersService.findById(req.user.userId);
    return user.toJSON();
  }

  @Post('users')
  async searchUsers(@Body() dto: SearchUsersDto, @Request() req) {
    const users = await this.usersService.searchUsers(dto.searchText, req.user.userId);
    return users.map((u) => u.toJSON());
  }

  @Post('user/change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(@Body() dto: ChangePasswordDto, @Request() req) {
    return this.usersService.changePassword(
      req.user.userId,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Post('user/:id')
  async updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @Request() req,
  ) {
    if (id !== req.user.userId) {
      throw new ForbiddenException('You can only update your own profile');
    }
    const user = await this.usersService.updateUser(id, dto);
    return user.toJSON();
  }
}
