"""Prompt template shared by training and inference (they MUST match)."""


def format_prompt(instruction: str, input_text: str = "") -> str:
    if input_text and input_text.strip():
        return (
            "Below is an instruction paired with an input. Write a response that completes the request.\n\n"
            f"### Instruction:\n{instruction.strip()}\n\n### Input:\n{input_text.strip()}\n\n### Response:\n"
        )
    return (
        "Below is an instruction. Write a response that completes the request.\n\n"
        f"### Instruction:\n{instruction.strip()}\n\n### Response:\n"
    )
