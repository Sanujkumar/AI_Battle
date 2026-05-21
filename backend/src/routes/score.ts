import { Router, Response } from "express";
import { prisma } from "../services/prisma";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { Server } from "socket.io";

export function createScoreRouter(io: Server) {
  const router = Router();
  router.use(authMiddleware);
  
  // HOST scores a submission
  router.post("/:code/score", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = (req.params.code as string).toLowerCase();
    const { submissionId, points, comment } = req.body;

    if (typeof points !== "number" || points < 0 || points > 10) {
      res.status(400).json({ error: "Points must be between 0 and 10" });
      return;
    }

    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) return void res.status(404).json({ error: "Room not found" });

    if (room.hostId !== req.user!.id) {
      return void res.status(403).json({ error: "Only the host can score submissions" });
    }

    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      include: { participant: true },
    });

    if (!submission || submission.roomId !== room.id) {
      return void res.status(404).json({ error: "Submission not found in this room" });
    }

    const existing = await prisma.score.findFirst({ where: { submissionId } });

    if (existing) {
      const updated = await prisma.score.update({
        where: { id: existing.id },
        data: { points, comment: comment || null },
      });

      io.to(room.id).emit("score:update", { submissionId, score: updated });
      return void res.json(updated);
    }

    const score = await prisma.score.create({
      data: {
        points,
        comment: comment || null,
        userId: req.user!.id,
        submissionId,
        participantId: submission.participantId,
      },
    });

    io.to(room.id).emit("score:update", { submissionId, score });
    res.json(score);
  });

  // HOST eliminates a participant
  router.post("/:code/eliminate", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = (req.params.code as string).toLowerCase();
    const { participantId } = req.body;

    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) return void res.status(404).json({ error: "Room not found" });

    if (room.hostId !== req.user!.id) {
      return void res.status(403).json({ error: "Only the host can eliminate participants" });
    }

    const participant = await prisma.participant.findUnique({
      where: { id: participantId },
      include: { user: true },
    });

    if (!participant || participant.roomId !== room.id) {
      return void res.status(404).json({ error: "Participant not found in this room" });
    }

    const updated = await prisma.participant.update({
      where: { id: participantId },
      data: { eliminated: true },
    });

    io.to(room.id).emit("player:eliminated", {
      participantId,
      userId: participant.userId,
      userName: participant.user.name,
    });

    res.json(updated);
  });

  // HOST ends the round
  router.post("/:code/round/end", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = (req.params.code as string).toLowerCase();

    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) return void res.status(404).json({ error: "Room not found" });

    if (room.hostId !== req.user!.id) {
      return void res.status(403).json({ error: "Only the host can end a round" });
    }

    const activeRound = await prisma.round.findFirst({
      where: { roomId: room.id, status: "ACTIVE" },
      include: {
        submissions: {
          include: { scores: true, user: true },
        },
      },
    });

    if (!activeRound) {
      return void res.status(400).json({ error: "No active round" });
    }

    const round = await prisma.round.update({
      where: { id: activeRound.id },
      data: { status: "FINISHED", endedAt: new Date() },
    });

    const ranked = activeRound.submissions
      .map((s) => ({
        userId: s.userId,
        userName: s.user?.name || "Unknown",
        submissionId: s.id,
        total: s.scores.reduce((sum, sc) => sum + sc.points, 0),
      }))
      .sort((a, b) => b.total - a.total);

    io.to(room.id).emit("round:end", { round, ranked });
    res.json({ round, ranked });
  });

  // HOST ends the room/game
  router.post("/:code/finish", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = (req.params.code as string).toLowerCase();

    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) return void res.status(404).json({ error: "Room not found" });

    if (room.hostId !== req.user!.id) {
      return void res.status(403).json({ error: "Only the host can finish the room" });
    }

    const participants = await prisma.participant.findMany({
      where: { roomId: room.id },
      include: {
        user: true,
        scores: true,
      },
    });

    const leaderboard = participants
      .map((p) => ({
        participantId: p.id,
        userId: p.userId,
        name: p.user?.name || "Unknown",
        eliminated: p.eliminated,
        totalScore: p.scores.reduce((sum, s) => sum + s.points, 0),
      }))
      .sort((a, b) => b.totalScore - a.totalScore);

    const updated = await prisma.room.update({
      where: { id: room.id },
      data: { status: "FINISHED" },
    });

    io.to(room.id).emit("room:finished", { leaderboard });
    res.json({ room: updated, leaderboard });
  });

  // RETRY a failed job
  router.post("/:code/submit/:jobId/retry", async (req: AuthRequest, res: Response): Promise<void> => {
    const code = (req.params.code as string).toLowerCase();
    const jobId = req.params.jobId as string; // ✅ FIXED

    const room = await prisma.room.findUnique({ where: { code } });
    if (!room) return void res.status(404).json({ error: "Room not found" });

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { submission: true },
    });

    if (!job || !job.submission || job.submission.roomId !== room.id) {
      return void res.status(404).json({ error: "Job not found" });
    }

    if (job.submission.userId !== req.user!.id && room.hostId !== req.user!.id) {
      return void res.status(403).json({ error: "Not authorized to retry this job" });
    }

    if (job.status !== "FAILED" && job.status !== "TIMED_OUT") {
      return void res.status(400).json({ error: "Only failed or timed-out jobs can be retried" });
    }

    const updated = await prisma.job.update({
      where: { id: jobId },
      data: { status: "QUEUED", error: null, result: null },
    });

    io.to(room.id).emit("job:update", {
      jobId: updated.id,
      submissionId: updated.submissionId,
      status: "QUEUED",
    });

    const { enqueueJob } = await import("../workers/jobWorker");
    enqueueJob(jobId, room.id);

    res.json(updated);
  });

  return router;
}