import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { requireAuth } from "./middleware/auth.js";
import authRoutes from "./routes/auth.js";
import datasetRoutes from "./routes/datasets.js";
import jobRoutes from "./routes/jobs.js";
import inferenceRoutes from "./routes/inference.js";
import internalRoutes from "./routes/internal.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: config.clientOrigin === "*" ? true : config.clientOrigin.split(",") }));
app.use(express.json({ limit: "1mb" }));
app.use(morgan(config.isProd ? "combined" : "dev"));

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, db: mongoose.connection.readyState === 1 })
);
app.get("/api/config", requireAuth, (_req, res) => res.json({ models: config.allowedModels }));

app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }), authRoutes);
app.use("/api/datasets", requireAuth, datasetRoutes);
app.use("/api/jobs", requireAuth, jobRoutes);
app.use("/api/inference", requireAuth, inferenceRoutes);
app.use("/internal", internalRoutes);

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.name === "MulterError" ? 400 : err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 && config.isProd ? "Internal server error" : err.message,
  });
});

mongoose
  .connect(config.mongoUri)
  .then(() => {
    const server = app.listen(config.port, () => console.log(`API listening on :${config.port}`));
    const stop = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
    process.on("SIGTERM", stop);
    process.on("SIGINT", stop);
  })
  .catch((e) => {
    console.error("MongoDB connection failed:", e.message);
    process.exit(1);
  });
