import { Router, Response } from "express";
import { prisma } from "../services/prisma";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { enqueueJob } from "../workers/jobWorker";
import { Server } from "socket.io";
import { nanoid } from "../utils/nanoid";

export function createRoomRouter(io: Server) {
  const router = Router();
  router.use(authMiddleware);

  // ✅ helper function
  function getCode(req: AuthRequest) {
    return (req.params.code as string).toLowerCase();
  }

  // CREATE ROOM
  router.post("/", async (req: AuthRequest, res: Response): Promise<void> => {
    const { challenge } = req.body;

    if (!challenge || typeof challenge !== "string" || challenge.trim().length < 5) {
      res.status(400).json({ error: "Challenge must be at least 5 characters" });
      return;
    }

    const code = nanoid().toLowerCase(); 

    const room = await prisma.room.create({   
      data: {
        code,
        challenge: challenge.trim(),
        hostId: req.user!.id,
      },
      include: { host: { select: { id: true, name: true } }, participants: true, rounds: true },
    });

    res.json(room);
  });

  // GET ROOM
  router.get("/:code", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = getCode(req);

    const room = await prisma.room.findUnique({
      where: { code },
      include: {
        host: { select: { id: true, name: true } },
        participants: {
          include: {
            user: { select: { id: true, name: true } },
            submissions: {
              include: { job: true, scores: true },
            },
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

    if (!room) {
      res.status(404).json({ error: "Room not found" });
      return;
    }

    res.json(room);
  });

  // JOIN ROOM
  router.post("/:code/join", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = getCode(req);

    const room = await prisma.room.findUnique({ where: { code } });

    if (!room) {
      res.status(404).json({ error: "Room not found" });
      return;
    }

    if (room.hostId === req.user!.id) {
      res.status(400).json({ error: "Host cannot join as participant" });
      return;
    }

    if (room.status === "FINISHED") {
      res.status(400).json({ error: "Room has ended" });
      return;
    }

    const existing = await prisma.participant.findUnique({
      where: { userId_roomId: { userId: req.user!.id, roomId: room.id } },
    });

    if (existing) {
      res.json({ message: "Already joined", participant: existing });
      return;
    }

    const participant = await prisma.participant.create({
      data: { userId: req.user!.id, roomId: room.id },
      include: { user: { select: { id: true, name: true } } },
    });

    io.to(room.id).emit("room:join", {
      participant: {
        id: participant.id,
        user: participant.user,
        eliminated: false,
      },
    });

    res.json(participant);
  });

  // START ROUND
  router.post("/:code/round/start", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = getCode(req);

    const room = await prisma.room.findUnique({ where: { code } });

    if (!room) {
      res.status(404).json({ error: "Room not found" });
      return;
    }

    if (room.hostId !== req.user!.id) {
      res.status(403).json({ error: "Only host can start a round" });
      return;
    }

    const activeRound = await prisma.round.findFirst({
      where: { roomId: room.id, status: "ACTIVE" },
    });

    if (activeRound) {
      res.status(400).json({ error: "A round is already active" });
      return;
    }

    const roundCount = await prisma.round.count({ where: { roomId: room.id } });

    const [round] = await prisma.$transaction([
      prisma.round.create({
        data: { roomId: room.id, number: roundCount + 1 },
      }),
      prisma.room.update({
        where: { id: room.id },
        data: { status: "ACTIVE" },
      }),
    ]);

    io.to(room.id).emit("round:start", { round });

    res.json(round);
  });

  // SUBMIT
  router.post("/:code/submit", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = getCode(req);
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 3) {
      res.status(400).json({ error: "Prompt must be at least 3 characters" });
      return;
    }

    const room = await prisma.room.findUnique({ where: { code } });

    if (!room) {
      res.status(404).json({ error: "Room not found" });
      return;
    }

    if (room.hostId === req.user!.id) {
      res.status(403).json({ error: "Host cannot submit as participant" });
      return;
    }

    const participant = await prisma.participant.findUnique({
      where: { userId_roomId: { userId: req.user!.id, roomId: room.id } },
    });

    if (!participant) {
      res.status(403).json({ error: "You are not a participant in this room" });
      return;
    }

    const activeRound = await prisma.round.findFirst({
      where: { roomId: room.id, status: "ACTIVE" },
    });

    if (!activeRound) {
      res.status(400).json({ error: "No active round" });
      return;
    }

    const submission = await prisma.submission.create({
      data: {
        prompt: prompt.trim(),
        userId: req.user!.id,
        roomId: room.id,
        roundId: activeRound.id,
        participantId: participant.id,
      },
      include: { user: { select: { id: true, name: true } } },
    });

    const job = await prisma.job.create({
      data: { submissionId: submission.id, status: "QUEUED" },
    });

    io.to(room.id).emit("submission:new", {
      submission: { ...submission, job: { id: job.id, status: "QUEUED" } },
    });

    enqueueJob(job.id, room.id);

    res.json({ submission, job });
  });

  return router;
}   