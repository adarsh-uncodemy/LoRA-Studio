import { Router } from "express";
import mongoose from "mongoose";
import Dataset from "../models/Dataset.js";
import Job, { TERMINAL } from "../models/Job.js";
import { requireTrainer } from "../middleware/auth.js";

// Endpoints used only by the trainer service (shared-secret protected).
const router = Router();
router.use(requireTrainer);

router.get("/datasets/:id/content", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).end();
  const ds = await Dataset.findById(req.params.id).select("content");
  if (!ds) return res.status(404).end();
  res.type("text/plain").send(ds.content);
});

router.post("/jobs/:id/update", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).end();
  const job = await Job.findById(req.params.id);
  if (!job) return res.status(404).end();
  if (TERMINAL.includes(job.status)) return res.json({ ignored: true });

  const { status, step, maxSteps, epoch, loss, log, error } = req.body || {};
  const set = {};
  const push = {};

  if (["running", "completed", "failed", "cancelled"].includes(status)) {
    set.status = status;
    if (status === "running" && !job.startedAt) set.startedAt = new Date();
    if (TERMINAL.includes(status)) set.finishedAt = new Date();
  }
  if (Number.isFinite(step)) set.step = step;
  if (Number.isFinite(maxSteps)) set.maxSteps = maxSteps;
  if (Number.isFinite(epoch)) set.epoch = epoch;
  if (typeof error === "string") set.error = error.slice(0, 2000);
  if (Number.isFinite(loss) && Number.isFinite(step))
    push.metrics = { $each: [{ step, epoch, loss }], $slice: -2000 };
  if (typeof log === "string")
    push.logs = { $each: [`${new Date().toISOString().slice(11, 19)} ${log.slice(0, 500)}`], $slice: -200 };

  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(push).length) update.$push = push;
  if (Object.keys(update).length) await Job.updateOne({ _id: job._id }, update);
  res.json({ ok: true });
});

export default router;
