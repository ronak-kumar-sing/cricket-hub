// Socket.IO: live score rooms and match chat.
const { Server } = require('socket.io');
const { randomUUID: uuidv4 } = require('node:crypto');
const { ChatMessage } = require('./models');
const { findUserByToken } = require('./middleware');

const MAX_MESSAGE_LENGTH = 500;

const attachSockets = (server, allowedOrigins) => {
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization']
    },
    transports: ['websocket', 'polling']
  });

  // Anyone may watch. Who you are comes from your token, never from the payload.
  io.use(async (socket, next) => {
    try {
      socket.data.user = await findUserByToken(socket.handshake.auth?.token);
    } catch (error) {
      console.error('Socket auth error:', error);
    }
    next();
  });

  const roomSize = (room) => io.sockets.adapter.rooms.get(room)?.size || 0;
  const emitViewerCount = (room) => {
    const event = room.startsWith('match_') ? 'viewer_count' : 'tournament_viewer_count';
    io.to(room).emit(event, roomSize(room));
  };

  io.on('connection', (socket) => {
    // Clients can send anything, including nothing, so every handler checks its
    // payload. An exception here would take the whole server down.
    const on = (event, idField, handler) => {
      socket.on(event, async (payload) => {
        try {
          const id = payload?.[idField];
          if (typeof id === 'string' && id) await handler(id, payload);
        } catch (error) {
          console.error(`Socket ${event} error:`, error);
        }
      });
    };

    on('join_match', 'match_id', async (matchId) => {
      const room = `match_${matchId}`;
      socket.join(room);
      emitViewerCount(room);

      const recent = await ChatMessage.find({ match_id: matchId })
        .sort({ created_at: -1 })
        .limit(50)
        .select('-_id -__v');
      socket.emit('recent_messages', recent.reverse());
    });

    on('join_tournament', 'tournament_id', (tournamentId) => {
      const room = `tournament_${tournamentId}`;
      socket.join(room);
      emitViewerCount(room);
    });

    on('send_message', 'match_id', async (matchId, { message }) => {
      const user = socket.data.user;
      const text = typeof message === 'string' ? message.trim() : '';

      if (!user) return socket.emit('chat_error', { error: 'Sign in to chat' });
      if (!text || text.length > MAX_MESSAGE_LENGTH) {
        return socket.emit('chat_error', { error: `Messages must be 1 to ${MAX_MESSAGE_LENGTH} characters` });
      }

      try {
        const saved = await ChatMessage.create({
          message_id: uuidv4(),
          match_id: matchId,
          user_id: user.user_id,
          user_name: user.name,
          user_picture: user.picture || null,
          message: text
        });
        const { _id, __v, ...data } = saved.toObject();
        io.to(`match_${matchId}`).emit('new_message', data);
      } catch (error) {
        console.error('Chat save error:', error);
        socket.emit('chat_error', { error: 'Failed to send message' });
      }
    });

    const leave = (room) => {
      socket.leave(room);
      emitViewerCount(room);
    };
    on('leave_match', 'match_id', (matchId) => leave(`match_${matchId}`));
    on('leave_tournament', 'tournament_id', (tournamentId) => leave(`tournament_${tournamentId}`));

    // "disconnecting" still knows the rooms; count again once they are left.
    socket.on('disconnecting', () => {
      const rooms = [...socket.rooms].filter((room) => room !== socket.id);
      setImmediate(() => rooms.forEach(emitViewerCount));
    });
  });

  return io;
};

module.exports = { attachSockets };
