import { Router, Request, Response } from "express";
import { prisma } from "../services/prisma";

const router = Router();

router.post("/login", async (req: Request, res: Response): Promise<void> => {
  const { name } = req.body;
  if (!name || typeof name !== "string" || name.trim().length < 2) {
    res.status(400).json({ error: "Name must be at least 2 characters" });
    return;
  }

  const user = await prisma.user.create({
    data: { name: name.trim() },
  });

  res.json({ id: user.id, name: user.name, token: user.token });
});

router.get("/me", async (req: Request, res: Response): Promise<void> => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const user = await prisma.user.findUnique({ where: { token } });
  if (!user) {
    res.status(401).json({ error: "Invalid token" });
    return;
  }

  res.json({ id: user.id, name: user.name, token: user.token });
});

export default router;
