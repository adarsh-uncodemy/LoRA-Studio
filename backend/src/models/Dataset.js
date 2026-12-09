import mongoose from "mongoose";

const datasetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    rows: { type: Number, required: true },
    content: { type: String, required: true }, // normalized JSONL
    preview: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model("Dataset", datasetSchema);
