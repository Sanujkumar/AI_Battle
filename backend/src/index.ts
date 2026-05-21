import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import authRouter from "./routes/auth";
import { createRoomRouter } from "./routes/rooms";
import { createScoreRouter } from "./routes/score";
import roundRoutes from "./routes/rounds";
import submissionRoutes from "./routes/submission";
import { setupSocket } from "./socket";
import { setIO } from "./workers/jobWorker";

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  },
});

app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:3000", credentials: true }));
app.use(express.json());

// Mount routes
app.use("/api/auth", authRouter);
app.use("/api/rooms", createRoomRouter(io));
// Score, eliminate, end-round, finish — all in score router, mounted under /api/rooms
app.use("/api/rooms", createScoreRouter(io));
// Legacy stubs (empty)
app.use("/api/rounds", roundRoutes);
app.use("/api/submission", submissionRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

setupSocket(io);
setIO(io);

const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
