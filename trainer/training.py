"""LoRA fine-tuning worker: one job at a time, progress reported to the Node API."""
import gc
import json
import math
import queue
import threading
import traceback

import requests
import torch
from torch.utils.data import Dataset
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    Trainer,
    TrainerCallback,
    TrainingArguments,
)
from peft import LoraConfig, get_peft_model

from common import format_prompt
from config import ADAPTER_DIR, TRAINER_SECRET

jobs: "queue.Queue[dict]" = queue.Queue()
cancel_flags: dict[str, bool] = {}


class SFTDataset(Dataset):
    """Instruction tuning data; loss is computed on the response tokens only."""

    def __init__(self, rows, tokenizer, max_len):
        self.items = []
        eos = tokenizer.eos_token_id
        for r in rows:
            p_ids = tokenizer(format_prompt(r["instruction"], r.get("input", "")), add_special_tokens=False)["input_ids"]
            o_ids = tokenizer(r["output"], add_special_tokens=False)["input_ids"] + [eos]
            ids = (p_ids + o_ids)[:max_len]
            labels = ([-100] * len(p_ids) + o_ids)[:max_len]
            if any(l != -100 for l in labels):
                self.items.append({"input_ids": ids, "labels": labels})

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        return self.items[i]


def make_collator(pad_id):
    def collate(batch):
        m = max(len(b["input_ids"]) for b in batch)
        ids = torch.full((len(batch), m), pad_id, dtype=torch.long)
        labels = torch.full((len(batch), m), -100, dtype=torch.long)
        attn = torch.zeros((len(batch), m), dtype=torch.long)
        for i, b in enumerate(batch):
            n = len(b["input_ids"])
            ids[i, :n] = torch.tensor(b["input_ids"])
            labels[i, :n] = torch.tensor(b["labels"])
            attn[i, :n] = 1
        return {"input_ids": ids, "labels": labels, "attention_mask": attn}

    return collate


def report(callback_url, **payload):
    try:
        requests.post(callback_url, json=payload, headers={"x-api-key": TRAINER_SECRET}, timeout=10)
    except Exception as e:  # never let reporting kill training
        print("report failed:", e)


class Reporter(TrainerCallback):
    def __init__(self, job_id, callback_url):
        self.job_id, self.url = job_id, callback_url

    def on_log(self, args, state, control, logs=None, **kw):
        if logs and "loss" in logs:
            report(self.url, step=state.global_step, maxSteps=state.max_steps,
                   epoch=round(state.epoch or 0, 2), loss=float(logs["loss"]))

    def on_step_end(self, args, state, control, **kw):
        if cancel_flags.get(self.job_id):
            control.should_training_stop = True


def run_job(job):
    job_id, url, cfg = job["job_id"], job["callback_url"], job["config"]
    if cancel_flags.get(job_id):
        return report(url, status="cancelled", log="Cancelled before start")
    model = trainer = None
    try:
        report(url, status="running", log=f"Starting job on {'GPU' if torch.cuda.is_available() else 'CPU'}")

        r = requests.get(job["dataset_url"], headers={"x-api-key": TRAINER_SECRET}, timeout=60)
        r.raise_for_status()
        rows = [json.loads(l) for l in r.text.splitlines() if l.strip()]
        report(url, log=f"Downloaded dataset: {len(rows)} examples")

        tok = AutoTokenizer.from_pretrained(job["base_model"])
        if tok.pad_token_id is None:
            tok.pad_token = tok.eos_token
        report(url, log=f"Loading base model {job['base_model']}")
        model = AutoModelForCausalLM.from_pretrained(job["base_model"], torch_dtype=torch.float32)

        lora = LoraConfig(
            r=cfg["loraR"], lora_alpha=cfg["loraAlpha"], lora_dropout=cfg["loraDropout"],
            target_modules="all-linear", bias="none", task_type="CAUSAL_LM",
        )
        model = get_peft_model(model, lora)
        trainable, total = model.get_nb_trainable_parameters()
        report(url, log=f"LoRA attached: {trainable:,} trainable / {total:,} params ({100*trainable/total:.2f}%)")

        ds = SFTDataset(rows, tok, cfg["maxLength"])
        if len(ds) == 0:
            raise ValueError("No usable training examples after tokenization")
        total_steps = math.ceil(len(ds) / cfg["batchSize"]) * int(cfg["epochs"])
        report(url, maxSteps=total_steps, step=0)

        args = TrainingArguments(
            output_dir=str(ADAPTER_DIR / f"_tmp_{job_id}"),
            num_train_epochs=cfg["epochs"],
            per_device_train_batch_size=cfg["batchSize"],
            learning_rate=cfg["learningRate"],
            warmup_ratio=0.05,
            lr_scheduler_type="cosine",
            logging_steps=max(1, total_steps // 100),
            save_strategy="no",
            report_to=[],
            fp16=torch.cuda.is_available(),
            remove_unused_columns=False,
            dataloader_num_workers=0,
            seed=42,
        )
        trainer = Trainer(model=model, args=args, train_dataset=ds,
                          data_collator=make_collator(tok.pad_token_id),
                          callbacks=[Reporter(job_id, url)])
        trainer.train()

        if cancel_flags.get(job_id):
            return report(url, status="cancelled", log="Training cancelled")

        out = ADAPTER_DIR / job_id
        model.save_pretrained(out)
        tok.save_pretrained(out)
        (out / "base_model.txt").write_text(job["base_model"])
        report(url, status="completed", step=total_steps, maxSteps=total_steps, log="Adapter saved. Done.")
    except Exception as e:
        traceback.print_exc()
        report(url, status="failed", error=str(e), log=f"Failed: {e}")
    finally:
        del model, trainer
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        cancel_flags.pop(job_id, None)


def worker():
    while True:
        run_job(jobs.get())
        jobs.task_done()


def start_worker():
    threading.Thread(target=worker, daemon=True, name="train-worker").start()
