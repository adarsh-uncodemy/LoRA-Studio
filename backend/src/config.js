const isProd = process.env.NODE_ENV === "production";

if (isProd && (!process.env.JWT_SECRET || !process.env.TRAINER_SECRET)) {
  console.error("JWT_SECRET and TRAINER_SECRET must be set in production");
  process.exit(1);
}

export const config = {
  isProd,
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGO_URI || "mongodb://localhost:27017/lora_studio",
  jwtSecret: process.env.JWT_SECRET || "dev-only-jwt-secret",
  trainerUrl: (process.env.TRAINER_URL || "http://localhost:8000").replace(/\/$/, ""),
  trainerSecret: process.env.TRAINER_SECRET || "dev-only-trainer-secret",
  // URL the trainer uses to reach this backend (callbacks + dataset download)
  internalUrl: (process.env.BACKEND_INTERNAL_URL || "http://localhost:5000").replace(/\/$/, ""),
  clientOrigin: process.env.CLIENT_ORIGIN || "*",
  allowedModels: (
    process.env.ALLOWED_MODELS ||
    "HuggingFaceTB/SmolLM2-135M-Instruct,HuggingFaceTB/SmolLM2-360M-Instruct,Qwen/Qwen2.5-0.5B-Instruct"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};
