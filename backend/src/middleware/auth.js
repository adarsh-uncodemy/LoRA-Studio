import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { config } from "../config.js";

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    req.userId = jwt.verify(token, config.jwtSecret).sub;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function requireTrainer(req, res, next) {
  const got = Buffer.from(String(req.headers["x-api-key"] || ""));
  const want = Buffer.from(config.trainerSecret);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}
