"""Match the app that recorded an input to a local mark. Never infer a provider."""

import base64
import re
from pathlib import Path

DIRECTORY = Path(__file__).resolve().parent / "vendor" / "logos"

# File stems and exact app aliases. A label is never treated as a filename.
APPS = {
    "claude-color": (
        "Claude Code",
        "Claude",
        "Claude.ai",
        "Claude Desktop",
        "Claude Agent",
        "Claude CLI",
        "Claude Code CLI",
    ),
    "codex-color": (
        "Codex",
        "OpenAI Codex",
        "Codex CLI",
        "Codex Desktop",
        "Codex App",
        "Codex Cloud",
    ),
    "devin": ("Devin", "Devin CLI", "Devin Desktop", "Devin Cloud", "Devin.ai"),
    "insomnia": ("Insomnia", "Insomnia for macOS"),
    "t3": ("T3", "T3 Code", "T3 Code Alpha", "T3 Code Beta", "T3 Code (Beta)"),
    "amp": ("Amp", "Amp Code", "Amp CLI", "Ampcode.com", "Sourcegraph Amp"),
    "cursor": ("Cursor", "Cursor Agent", "Cursor CLI", "Cursor IDE"),
    "pi": ("Pi", "Pi CLI", "Pi Coding Agent", "Pi Agent"),
    "geminicli-color": ("Gemini CLI", "Google Gemini CLI"),
    "githubcopilot": (
        "Copilot CLI",
        "GitHub Copilot",
        "GitHub Copilot CLI",
        "GitHub Copilot Chat",
    ),
    "opencode": ("OpenCode", "OpenCode CLI", "OpenCode Desktop"),
    "openai": ("ChatGPT", "ChatGPT Desktop", "ChatGPT.com", "OpenAI ChatGPT"),
    "gemini-color": ("Gemini", "Google Gemini"),
    "antigravity-color": ("Antigravity", "Google Antigravity", "Antigravity CLI"),
    "cline": ("Cline", "Cline CLI"),
    "codebuddy-color": ("CodeBuddy", "CodeBuddy CLI"),
    "copilot-color": ("Microsoft Copilot",),
    "deepseek-color": ("DeepSeek", "DeepSeek Chat"),
    "goose": ("Goose", "Goose CLI", "Block Goose"),
    "grok": ("Grok", "Grok Build", "Grok CLI"),
    "hermesagent": ("Hermes Agent", "Hermes CLI"),
    "kilocode": ("Kilo Code", "Kilo CLI", "Kilo"),
    "kimi-color": ("Kimi", "Kimi CLI", "Kimi Code", "Kimi Code CLI"),
    "kiro-color": ("Kiro", "Kiro CLI", "Kiro IDE"),
    "lovable-color": ("Lovable",),
    "mistral-color": ("Mistral", "Le Chat", "Mistral Vibe", "Mistral Vibe CLI"),
    "ollama": ("Ollama",),
    "openclaw-color": ("OpenClaw",),
    "openhands-color": ("OpenHands", "OpenHands CLI"),
    "perplexity-color": ("Perplexity",),
    "qoder-color": ("Qoder", "Qoder CLI"),
    "qwen-color": ("Qwen", "Qwen Code", "Qwen Code CLI"),
    "replit-color": ("Replit", "Replit Agent"),
    "roocode": ("Roo Code",),
    "trae-color": ("Trae", "Trae IDE"),
    "v0": ("v0", "v0.dev", "Vercel v0"),
    "windsurf": ("Windsurf", "Windsurf Editor"),
}


def normalize(label):
    return re.sub(r"[\s_-]+", "", label.casefold())


ALIASES = {normalize(alias): stem for stem, labels in APPS.items() for alias in labels}


def logo_for(label):
    # Unmapped T3 instances are emitted as "T3 · instance" by wrapped.t3.
    if label.casefold().startswith("t3 · "):
        return "t3"
    return ALIASES.get(normalize(label))


def reveal_id(moment):
    """Only an explicit editorial choice naming a product in the quote."""
    name = moment.get("reveal_logo")
    if isinstance(name, str) and re.search(
        rf"(?<![a-z0-9]){re.escape(name.casefold())}(?![a-z0-9])",
        moment.get("punchline", "").casefold(),
    ):
        return ALIASES.get(normalize(name))
    return None


def bundle(data):
    """Embed relevant assets once, referencing existing row and story indices."""
    result = {}

    def add(key, field, index):
        if not key:
            return
        if key not in result:
            svg = (DIRECTORY / (key + ".svg")).read_bytes()
            result[key] = {
                "svg": base64.b64encode(svg).decode("ascii"),
                "rows": [],
                "reveals": [],
            }
        result[key][field].append(index)

    seen = set()
    for index, row in enumerate(data["rows"]):
        label = row[2]
        if label not in seen:
            seen.add(label)
            add(logo_for(label), "rows", index)
    for index, moment in enumerate(data["moments"]):
        add(reveal_id(moment), "reveals", index)
    return result
