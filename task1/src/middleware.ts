import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "./prisma";

const JWT_SECRET = process.env.JWT_SECRET!;

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing authorization header" });
  }
  const token = header.split(" ")[1];
  if (!token) {
    return res.status(401).json({ error: "Missing token" });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (!payload || typeof payload !== "object" || !("userId" in payload)) {
      throw new Error("Invalid token payload");
    }
    req.userId = (payload as any).userId;
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid token" });
  }
}

export async function ensureCreator(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const launchId = req.params.id;
  if (!launchId) {
    return res.status(400).json({ error: "Launch id required" });
  }
  const launch = await prisma.launch.findUnique({ where: { id: launchId } });
  if (!launch) {
    return res.status(404).json({ error: "Launch not found" });
  }
  if (launch.creatorId !== req.userId) {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
}

