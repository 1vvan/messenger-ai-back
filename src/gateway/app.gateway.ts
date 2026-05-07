import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';

@WebSocketGateway({
  cors: {
    origin: 'http://localhost:3000',
    credentials: true,
  },
})
export class AppGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private jwtService: JwtService,
    private usersService: UsersService,
  ) {}

  async handleConnection(socket: Socket) {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(' ')[1];

      if (!token) {
        socket.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      const userId = payload.sub;

      socket.data.userId = userId;

      await this.usersService.setOnlineStatus(userId, true);

      this.server.emit('user-online', { userId });
    } catch (error) {
      socket.disconnect();
    }
  }

  async handleDisconnect(socket: Socket) {
    const userId = socket.data?.userId;
    if (userId) {
      const lastSeen = new Date();
      await this.usersService.setOnlineStatus(userId, false);
      this.server.emit('user-offline', { userId, lastSeen: lastSeen.toISOString() });
    }
  }

  @SubscribeMessage('join')
  handleJoin(
    @MessageBody() data: { chatId: string },
    @ConnectedSocket() socket: Socket,
  ) {
    socket.join(data.chatId);
  }

  @SubscribeMessage('leave')
  handleLeave(
    @MessageBody() data: { chatId: string },
    @ConnectedSocket() socket: Socket,
  ) {
    socket.leave(data.chatId);
  }

  @SubscribeMessage('typing')
  handleTyping(
    @MessageBody() data: { chatId: string },
    @ConnectedSocket() socket: Socket,
  ) {
    socket.to(data.chatId).emit('typing', {
      chatId: data.chatId,
      userId: socket.data.userId,
    });
  }

  @SubscribeMessage('stop-typing')
  handleStopTyping(
    @MessageBody() data: { chatId: string },
    @ConnectedSocket() socket: Socket,
  ) {
    socket.to(data.chatId).emit('stop-typing', {
      chatId: data.chatId,
      userId: socket.data.userId,
    });
  }

  emitNewMessage(chatId: string, message: any) {
    this.server.to(chatId).emit('new-message', message);
  }

  emitMessageDeleted(chatId: string, messageId: string) {
    this.server.to(chatId).emit('message-deleted', { chatId, messageId });
  }

  emitMessageEdited(chatId: string, message: any) {
    this.server.to(chatId).emit('message-edited', message);
  }
}
