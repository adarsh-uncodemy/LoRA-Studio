import hmac
import re
import shutil
import tempfile
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

import inference
import training
from config import ADAPTER_DIR, TRAINER_SECRET

app = FastAPI(title="LoRA Trainer Service")
ID_RE = re.compile(r"^[a-f0-9]{24}$")


def auth(x_api_key: str = Header(default="")):
    if not hmac.compare_digest(x_api_key, TRAINER_SECRET):
        raise HTTPException(401, "Unauthorized")


def check_id(job_id: str):
    if not ID_RE.match(job_id):
        raise HTTPException(400, "Invalid job id")


class TrainRequest(BaseModel):
    job_id: str
    base_model: str
    dataset_url: str
    callback_url: str
    config: dict


class GenerateRequest(BaseModel):
    base_model: str
    adapter_id: str | None = None
    instruction: str
    input: str = ""
    max_new_tokens: int = Field(128, ge=1, le=512)
    temperature: float = Field(0.7, ge=0, le=2)


@app.on_event("startup")
def _startup():
    training.start_worker()


@app.get("/health")
def health():
    return {"ok": True, "queued": training.jobs.qsize()}


@app.post("/train", dependencies=[Depends(auth)])
def train(req: TrainRequest):
    check_id(req.job_id)
    training.jobs.put(req.model_dump())
    return {"queued": True, "position": training.jobs.qsize()}


@app.post("/cancel/{job_id}", dependencies=[Depends(auth)])
def cancel(job_id: str):
    check_id(job_id)
    training.cancel_flags[job_id] = True
    return {"ok": True}


@app.post("/generate", dependencies=[Depends(auth)])
def generate(req: GenerateRequest):
    if req.adapter_id:
        check_id(req.adapter_id)
    try:
        text = inference.generate(req.base_model, req.adapter_id, req.instruction,
                                  req.input, req.max_new_tokens, req.temperature)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        raise HTTPException(500, f"Generation failed: {e}")
    return {"text": text}


@app.get("/adapters/{job_id}/download", dependencies=[Depends(auth)])
def download(job_id: str):
    check_id(job_id)
    src = ADAPTER_DIR / job_id
    if not src.exists():
        raise HTTPException(404, "Adapter not found")
    tmp = tempfile.mkdtemp()
    archive = shutil.make_archive(str(Path(tmp) / job_id), "zip", src)
    return FileResponse(archive, media_type="application/zip",
                        background=BackgroundTask(shutil.rmtree, tmp, ignore_errors=True))


@app.delete("/adapters/{job_id}", dependencies=[Depends(auth)])
def delete_adapter(job_id: str):
    check_id(job_id)
    inference.forget_adapter(job_id)
    shutil.rmtree(ADAPTER_DIR / job_id, ignore_errors=True)
    return {"ok": True}
