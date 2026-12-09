"""Loads base models once and swaps LoRA adapters on demand."""
import threading

import torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

from common import format_prompt
from config import ADAPTER_DIR

device = "cuda" if torch.cuda.is_available() else "cpu"
_lock = threading.Lock()
_bases: dict[str, dict] = {}


def _get_base(name):
    if name not in _bases:
        tok = AutoTokenizer.from_pretrained(name)
        if tok.pad_token_id is None:
            tok.pad_token = tok.eos_token
        model = AutoModelForCausalLM.from_pretrained(name, torch_dtype=torch.float32).to(device).eval()
        _bases[name] = {"tok": tok, "model": model, "peft": None, "adapters": set()}
    return _bases[name]


def forget_adapter(adapter_id):
    with _lock:
        for b in _bases.values():
            if b["peft"] is not None and adapter_id in b["adapters"]:
                try:
                    b["peft"].delete_adapter(adapter_id)
                except Exception:
                    pass
                b["adapters"].discard(adapter_id)


def generate(base_model, adapter_id, instruction, input_text, max_new_tokens, temperature):
    with _lock:
        b = _get_base(base_model)
        tok = b["tok"]
        inputs = tok(format_prompt(instruction, input_text), return_tensors="pt").to(device)
        kwargs = dict(
            max_new_tokens=max_new_tokens,
            pad_token_id=tok.pad_token_id,
            eos_token_id=tok.eos_token_id,
            repetition_penalty=1.1,
        )
        if temperature > 0:
            kwargs.update(do_sample=True, temperature=temperature, top_p=0.9)
        else:
            kwargs.update(do_sample=False)

        with torch.no_grad():
            if adapter_id:
                path = ADAPTER_DIR / adapter_id
                if not path.exists():
                    raise FileNotFoundError("Adapter not found")
                if b["peft"] is None:
                    b["peft"] = PeftModel.from_pretrained(b["model"], str(path), adapter_name=adapter_id).eval()
                    b["adapters"].add(adapter_id)
                elif adapter_id not in b["adapters"]:
                    b["peft"].load_adapter(str(path), adapter_name=adapter_id)
                    b["adapters"].add(adapter_id)
                b["peft"].set_adapter(adapter_id)
                out = b["peft"].generate(**inputs, **kwargs)
            elif b["peft"] is not None:
                with b["peft"].disable_adapter():
                    out = b["peft"].generate(**inputs, **kwargs)
            else:
                out = b["model"].generate(**inputs, **kwargs)

        text = tok.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True)
        return text.split("\n### ")[0].strip()
