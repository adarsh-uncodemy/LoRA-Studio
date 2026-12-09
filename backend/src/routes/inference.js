import { Router } from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import Job from "../models/Job.js";
import { config } from "../config.js";
import { trainerFetch } from "../trainer.js";

const router = Router();
router.use(rateLimit({ windowMs: 60 * 1000, limit: 30 }));

router.post("/", async (req, res) => {
  const { jobId, baseModel, prompt, input = "", maxNewTokens = 128, temperature = 0.7 } = req.body || {};
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000)
    return res.status(400).json({ error: "Prompt is required (max 4000 chars)" });

  let model = baseModel;
  let adapterId = null;
  if (jobId) {
    if (!mongoose.isValidObjectId(jobId)) return res.status(400).json({ error: "Invalid jobId" });
    const job = await Job.findOne({ _id: jobId, user: req.userId, status: "completed" });
    if (!job) return res.status(404).json({ error: "Completed job not found" });
    model = job.baseModel;
    adapterId = job.id;
  }
  if (!config.allowedModels.includes(model)) return res.status(400).json({ error: "Base model is not allowed" });

  try {
    const r = await trainerFetch("/generate", {
      method: "POST",
      timeout: 180000,
      body: {
        base_model: model,
        adapter_id: adapterId,
        instruction: prompt,
        input: String(input).slice(0, 4000),
        max_new_tokens: Math.min(512, Math.max(1, Number(maxNewTokens) || 128)),
        temperature: Math.min(2, Math.max(0, Number(temperature) || 0)),
      },
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: data.detail || "Trainer error" });
    res.json({ text: data.text, model, adapter: adapterId });
  } catch (e) {
    res.status(502).json({ error: `Inference failed: ${e.message}` });
  }
});

export default router;
