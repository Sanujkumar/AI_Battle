import { Server } from "socket.io";
import { prisma } from "../services/prisma";
import { aiProvider } from "../services/aiProvider";

interface JobTask {
  jobId: string;
  roomId: string;
  attempts: number;
}

const queue: JobTask[] = [];
let processing = false;
let ioInstance: Server | null = null;

const MAX_ATTEMPTS = 3;
const JOB_TIMEOUT_MS = 30000; // 30 second timeout

export function setIO(io: Server) {
  ioInstance = io;
}

export function enqueueJob(jobId: string, roomId: string, attempts = 0) {
  queue.push({ jobId, roomId, attempts });
  if (!processing) {
    processNext();
  }
}

async function processNext() {
  if (queue.length === 0) {
    processing = false;
    return;
  }

  processing = true;
  const task = queue.shift()!;
  const io = ioInstance;

  try {
    // Mark RUNNING
    const job = await prisma.job.update({
      where: { id: task.jobId },
      data: { status: "RUNNING" },
      include: {
        submission: {
          include: { participant: true },
        },
      },
    });

    io?.to(task.roomId).emit("job:update", {
      jobId: job.id,
      submissionId: job.submissionId,
      status: "RUNNING",
    });

    const challenge = await getRoomChallenge(task.roomId);

    // Race: generation vs timeout
    const result = await Promise.race([
      aiProvider.generate(job.submission.prompt, challenge),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Generation timed out")), JOB_TIMEOUT_MS)
      ),
    ]);

    const updated = await prisma.job.update({
      where: { id: task.jobId },
      data: { status: "COMPLETED", result, error: null },
    });

    io?.to(task.roomId).emit("job:update", {
      jobId: updated.id,
      submissionId: updated.submissionId,
      status: "COMPLETED",
      result,
    });

    io?.to(task.roomId).emit("result:ready", {
      submissionId: updated.submissionId,
      userId: job.submission.userId,
      result,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    const isTimeout = errorMessage.includes("timed out");
    const newStatus = isTimeout ? "TIMED_OUT" : "FAILED";

    // Auto-retry on transient errors (not timeout) up to MAX_ATTEMPTS
    if (!isTimeout && task.attempts < MAX_ATTEMPTS - 1) {
      console.log(`Job ${task.jobId} failed (attempt ${task.attempts + 1}/${MAX_ATTEMPTS}), re-queuing...`);
      await new Promise((r) => setTimeout(r, 2000 * (task.attempts + 1))); // exponential backoff
      queue.unshift({ ...task, attempts: task.attempts + 1 });
    } else {
      const failedJob = await prisma.job.update({
        where: { id: task.jobId },
        data: { status: newStatus as any, error: errorMessage },
      });

      io?.to(task.roomId).emit("job:update", {
        jobId: failedJob.id,
        submissionId: failedJob.submissionId,
        status: newStatus,
        error: errorMessage,
      });
    }
  }

  // Small delay before next job
  setTimeout(() => processNext(), 100);
}

async function getRoomChallenge(roomId: string): Promise<string> {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  return room?.challenge || "Creative challenge";
}
