import mongoose from "mongoose";

export const TERMINAL = ["completed", "failed", "cancelled"];

const jobSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    dataset: { type: mongoose.Schema.Types.ObjectId, ref: "Dataset", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    baseModel: { type: String, required: true },
    params: {
      epochs: Number,
      learningRate: Number,
      batchSize: Number,
      loraR: Number,
      loraAlpha: Number,
      loraDropout: Number,
      maxLength: Number,
    },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed", "cancelled"],
      default: "queued",
      index: true,
    },
    step: { type: Number, default: 0 },
    maxSteps: { type: Number, default: 0 },
    epoch: { type: Number, default: 0 },
    metrics: { type: [{ _id: false, step: Number, epoch: Number, loss: Number }], default: [] },
    logs: { type: [String], default: [] },
    error: String,
    startedAt: Date,
    finishedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model("Job", jobSchema);
