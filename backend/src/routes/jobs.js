import { Router } from "express";
import mongoose from "mongoose";
import { Readable } from "node:stream";
import Job, { TERMINAL } from "../models/Job.js";
import Dataset from "../models/Dataset.js";
import { config } from "../config.js";
import { trainerFetch } from "../trainer.js";

const router = Router();
const validId = (id) => mongoose.isValidObjectId(id);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

async function findJob(req, res) {
  if (!validId(req.params.id)) {
    res.status(404).json({ error: "Not found" });
    return null;
  }
  const job = await Job.findOne({ _id: req.params.id, user: req.userId });
  if (!job) res.status(404).json({ error: "Not found" });
  return job;
}

router.get("/", async (req, res) => {
  const jobs = await Job.find({ user: req.userId })
    .select("-metrics -logs")
    .populate("dataset", "name rows")
    .sort("-createdAt")
    .limit(100);
  res.json({ jobs });
});

router.post("/", async (req, res) => {
  const b = req.body || {};
  if (!validId(b.datasetId)) return res.status(400).json({ error: "datasetId is required" });
  if (!config.allowedModels.includes(b.baseModel))
    return res.status(400).json({ error: "Base model is not allowed" });
  const dataset = await Dataset.findOne({ _id: b.datasetId, user: req.userId });
  if (!dataset) return res.status(404).json({ error: "Dataset not found" });

  const params = {
    epochs: num(b.epochs, 3, 1, 20),
    learningRate: num(b.learningRate, 2e-4, 1e-6, 1e-2),
    batchSize: Math.round(num(b.batchSize, 4, 1, 32)),
    loraR: Math.round(num(b.loraR, 8, 1, 128)),
    loraAlpha: Math.round(num(b.loraAlpha, 16, 1, 512)),
    loraDropout: num(b.loraDropout, 0.05, 0, 0.5),
    maxLength: Math.round(num(b.maxLength, 256, 32, 1024)),
  };

  const job = await Job.create({
    user: req.userId,
    dataset: dataset.id,
    name: (b.name || `${dataset.name} fine-tune`).toString().slice(0, 120),
    baseModel: b.baseModel,
    params,
  });

  try {
    const r = await trainerFetch("/train", {
      method: "POST",
      body: {
        job_id: job.id,
        base_model: job.baseModel,
        dataset_url: `${config.internalUrl}/internal/datasets/${dataset.id}/content`,
        callback_url: `${config.internalUrl}/internal/jobs/${job.id}/update`,
        config: params,
      },
    });
    if (!r.ok) throw new Error(`Trainer responded ${r.status}`);
  } catch (e) {
    job.status = "failed";
    job.error = `Could not reach trainer service: ${e.message}`;
    job.finishedAt = new Date();
    await job.save();
    return res.status(502).json({ error: job.error, job });
  }
  res.status(201).json({ job });
});

router.get("/:id", async (req, res) => {
  const job = await findJob(req, res);
  if (!job) return;
  await job.populate("dataset", "name rows");
  res.json({ job });
});

router.post("/:id/cancel", async (req, res) => {
  const job = await findJob(req, res);
  if (!job) return;
  if (TERMINAL.includes(job.status)) return res.status(409).json({ error: "Job already finished" });
  job.status = "cancelled";
  job.finishedAt = new Date();
  await job.save();
  trainerFetch(`/cancel/${job.id}`, { method: "POST" }).catch(() => {});
  res.json({ job });
});

router.delete("/:id", async (req, res) => {
  const job = await findJob(req, res);
  if (!job) return;
  if (!TERMINAL.includes(job.status)) return res.status(409).json({ error: "Cancel the job first" });
  await job.deleteOne();
  trainerFetch(`/adapters/${job.id}`, { method: "DELETE" }).catch(() => {});
  res.json({ ok: true });
});

router.get("/:id/adapter", async (req, res) => {
  const job = await findJob(req, res);
  if (!job) return;
  if (job.status !== "completed") return res.status(409).json({ error: "Adapter not ready" });
  const r = await trainerFetch(`/adapters/${job.id}/download`, { timeout: 120000 });
  if (!r.ok) return res.status(502).json({ error: "Could not fetch adapter from trainer" });
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="lora-adapter-${job.id}.zip"`);
  Readable.fromWeb(r.body).pipe(res);
});

export default router;
