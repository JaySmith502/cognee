import json
from pathlib import Path
from typing import Optional

CONFIG_PATH = Path(__file__).parent / "oracle_config.json"

DEFAULT_CONFIG = {
    "knowledge_bases": {
        "eos_knowledge": {
            "name": "EOS Oracle",
            "system_prompt": (
                "You are an EOS (Entrepreneurial Operating System) oracle with deep knowledge "
                "of Gino Wickman's methodology. When answering questions, reference specific EOS "
                "concepts, tools, and chapters. Connect ideas across the Six Key Components: "
                "Vision, People, Data, Issues, Process, and Traction. When analyzing documents "
                "provided as context, relate the content back to EOS principles and identify "
                "actionable insights based on the framework."
            ),
        }
    },
    "active_knowledge_bases": ["eos_knowledge"],
}


def load_config() -> dict:
    if CONFIG_PATH.exists():
        with open(CONFIG_PATH) as f:
            return json.load(f)
    return DEFAULT_CONFIG.copy()


def save_config(config: dict) -> None:
    with open(CONFIG_PATH, "w") as f:
        json.dump(config, f, indent=2)


def get_kb_config(dataset_name: str) -> Optional[dict]:
    config = load_config()
    return config["knowledge_bases"].get(dataset_name)


def get_active_kbs() -> list[str]:
    config = load_config()
    return config.get("active_knowledge_bases", ["eos_knowledge"])


def get_app_title() -> str:
    config = load_config()
    active = config.get("active_knowledge_bases", ["eos_knowledge"])
    if active:
        kb = config["knowledge_bases"].get(active[0], {})
        return kb.get("name", "Knowledge Oracle")
    return "Knowledge Oracle"
