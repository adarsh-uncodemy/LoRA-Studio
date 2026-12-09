# ⚡ LoRA Studio — Small LLM Fine-Tuning with LoRA (MERN + Python trainer)

Upload an instruction dataset, fine-tune a small open model with **LoRA**, watch the loss curve live,
compare **base vs fine-tuned** answers, and download the adapter.

```
React (Vite) ──► nginx ──► Express API ──► MongoDB
                              │   ▲
                 train/generate   │ progress callbacks
                              ▼   │
                     Python FastAPI trainer (Hugging Face transformers + PEFT)
```

**Why a Python service?** LoRA training needs PyTorch/PEFT, which have no Node equivalent. Node/Express/Mongo/React
own everything else: auth, datasets, job tracking, UI. The trainer is private (only reachable by the API, via a shared secret).

## Features
- JWT auth (register/login), per-user data isolation
- Dataset upload: `.jsonl`, `.json`, `.csv` (`instruction`/`prompt`/`question`, optional `input`, `output`/`response`/`answer`)
- LoRA fine-tuning (`target_modules="all-linear"`, loss on response tokens only), single-worker job queue
- Live progress, loss chart, logs, cancel, delete
- Playground: same prompt → fine-tuned vs base model side by side
- Adapter download (zip of `adapter_model.safetensors` + config)
- Model allow-list, input validation, rate limits, helmet, Docker healthchecks

## Run with Docker (recommended)
```bash
cp .env.example .env
# fill JWT_SECRET and TRAINER_SECRET:  openssl rand -hex 32
docker compose up --build -d
# open http://localhost:8080
```
1. Register → **Datasets** → upload `sample-data/support-bot.jsonl`
2. **Training jobs → New fine-tune** (defaults are fine; first run downloads the base model)
3. When completed → **Try it** in the Playground, e.g. *"How do I reset my password?"*

CPU training of SmolLM2-135M on the sample set takes a few minutes. Use `Dockerfile.gpu` for CUDA (see below).

## Local development (no Docker)
```bash
# 1. MongoDB running locally (or use Atlas)
# 2. Trainer
cd trainer && python -m venv .venv && source .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu   # or default wheel for GPU
pip install -r requirements.txt
TRAINER_SECRET=dev-only-trainer-secret ADAPTER_DIR=./adapters uvicorn main:app --port 8000
# 3. Backend
cd backend && cp .env.example .env && npm install && npm run dev
# 4. Frontend
cd frontend && npm install && npm run dev      # http://localhost:5173 (proxies /api to :5000)
```

## Deployment options
**A. Single VM (simplest):** any Linux VM + Docker → `docker compose up -d`, put Caddy/Traefik/Cloudflare in front for HTTPS.
Add swap or ≥8 GB RAM for CPU training.

**B. GPU:** in `docker-compose.yml` set `trainer.build` to use `Dockerfile.gpu` and add
```yaml
    deploy:
      resources:
        reservations:
          devices: [{ driver: nvidia, count: 1, capabilities: [gpu] }]
```
(requires the NVIDIA Container Toolkit). Larger models can be added via `ALLOWED_MODELS`.

**C. Split hosting:** MongoDB Atlas + Express on Render/Railway/Fly + React on Vercel/Netlify (set `VITE_API_URL`
at build time and `CLIENT_ORIGIN` on the API) + the trainer on a VM/GPU host. The trainer must be reachable from the
API (`TRAINER_URL`) and the API must be reachable from the trainer (`BACKEND_INTERNAL_URL`) — keep both behind the shared
`TRAINER_SECRET`, ideally on a private network.

## Environment variables
| Service | Variable | Purpose |
|---|---|---|
| backend | `MONGO_URI`, `JWT_SECRET`, `TRAINER_SECRET` | DB + signing + trainer auth (secrets required in production) |
| backend | `TRAINER_URL`, `BACKEND_INTERNAL_URL` | where the API finds the trainer / where the trainer finds the API |
| backend | `CLIENT_ORIGIN`, `ALLOWED_MODELS` | CORS origins, selectable base models |
| trainer | `TRAINER_SECRET`, `ADAPTER_DIR`, `HF_HOME` | auth, adapter storage, model cache |
| frontend | `VITE_API_URL` | only for cross-origin API |

## API summary
`POST /api/auth/register|login` · `GET /api/auth/me` · `GET/POST /api/datasets` · `GET/POST /api/jobs` ·
`GET /api/jobs/:id` · `POST /api/jobs/:id/cancel` · `GET /api/jobs/:id/adapter` · `POST /api/inference` · `GET /api/health`

## Known limits / next steps
- One training job at a time (in-process queue); jobs in flight are lost if the trainer restarts (the UI would show them stuck as running — cancel/delete them).
- Datasets are stored in MongoDB (5 MB upload cap). Move to GridFS/S3 for larger data.
- Progress uses polling (2.5 s); swap for SSE/WebSockets if desired.
- No email verification or password reset flow.
