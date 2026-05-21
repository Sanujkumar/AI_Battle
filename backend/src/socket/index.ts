import { Server, Socket } from "socket.io";
import { prisma } from "../services/prisma";

export function setupSocket(io: Server) {
  io.on("connection", (socket: Socket) => {

    // Client emits room:join to subscribe to room events
    socket.on("room:join", async ({ roomId, token }: { roomId: string; token: string }) => {
      try {
        // Authenticate via token
        const user = await prisma.user.findUnique({ where: { token } });
        if (!user) {
          socket.emit("error", { message: "Invalid token" });
          return;
        }

        // Verify room exists
        const room = await prisma.room.findUnique({ where: { id: roomId } });
        if (!room) {
          socket.emit("error", { message: "Room not found" });
          return;
        }

        // Verify user is host or participant
        const isHost = room.hostId === user.id;
        const participant = await prisma.participant.findUnique({
          where: { userId_roomId: { userId: user.id, roomId } },
        });

        if (!isHost && !participant) {
          socket.emit("error", { message: "You are not in this room" });
          return;
        }

        // Attach user to socket for disconnect handling
        (socket as any).user = user;
        (socket as any).roomId = roomId;

        socket.join(roomId);

        // Send full current room state (reconnection-safe)
        const fullRoom = await prisma.room.findUnique({
          where: { id: roomId },
          include: {
            host: { select: { id: true, name: true } },
            participants: {
              include: {
                user: { select: { id: true, name: true } },
                submissions: { include: { job: true, scores: true } },
              },
            },
            rounds: {
              include: {
                submissions: {
                  include: {
                    user: { select: { id: true, name: true } },
                    job: true,
                    scores: true,
                  },
                },
              },
            },
          },
        });

        socket.emit("room:state", { room: fullRoom });

        // Notify others that a user reconnected/joined
        socket.to(roomId).emit("player:joined", {
          userId: user.id,
          name: user.name,
        });

      } catch (err) {
        console.error("Socket room:join error:", err);
        socket.emit("error", { message: "Something went wrong" });
      }
    });

    socket.on("disconnect", async () => {
      const user = (socket as any).user;
      const roomId = (socket as any).roomId;
      if (!user || !roomId) return;

      socket.to(roomId).emit("player:left", {
        userId: user.id,
        name: user.name,
      });
    });
  });
}
