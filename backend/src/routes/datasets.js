import { Router } from "express";
import multer from "multer";
import mongoose from "mongoose";
import Dataset from "../models/Dataset.js";
import Job, { TERMINAL } from "../models/Job.js";
import { parseDataset } from "../utils/parseDataset.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const validId = (id) => mongoose.isValidObjectId(id);

router.get("/", async (req, res) => {
  const items = await Dataset.find({ user: req.userId }).select("-content").sort("-createdAt");
  res.json({ datasets: items });
});

router.post("/", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Attach a file in the 'file' field" });
  let rows;
  try {
    rows = parseDataset(req.file.buffer, req.file.originalname);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const name = (req.body?.name || req.file.originalname).toString().slice(0, 120);
  const ds = await Dataset.create({
    user: req.userId,
    name,
    rows: rows.length,
    content: rows.map((r) => JSON.stringify(r)).join("\n"),
    preview: rows.slice(0, 5),
  });
  const { content, ...safe } = ds.toObject();
  res.status(201).json({ dataset: safe });
});

router.get("/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: "Not found" });
  const ds = await Dataset.findOne({ _id: req.params.id, user: req.userId }).select("-content");
  if (!ds) return res.status(404).json({ error: "Not found" });
  res.json({ dataset: ds });
});

router.delete("/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: "Not found" });
  const active = await Job.exists({
    dataset: req.params.id,
    user: req.userId,
    status: { $nin: TERMINAL },
  });
  if (active) return res.status(409).json({ error: "Dataset is used by an active job" });
  const ds = await Dataset.findOneAndDelete({ _id: req.params.id, user: req.userId });
  if (!ds) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true });
});

export default router;
