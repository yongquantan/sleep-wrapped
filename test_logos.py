"""Check attribution, aliases, privacy and bundled artwork without a network."""

import base64
import unittest
from datetime import datetime, timezone
from xml.etree import ElementTree

import logos
from moments import record, verify


class Logos(unittest.TestCase):
    def test_supported_tools_and_exports(self):
        tools = [
            "Claude Code",
            "Codex",
            "Devin",
            "T3 Code",
            "Amp",
            "Cursor",
            "Pi",
            "Gemini CLI",
            "Copilot CLI",
            "OpenCode",
            "ChatGPT",
            "Claude.ai",
        ]
        for name in tools:
            with self.subTest(name=name):
                self.assertIsNotNone(logos.logo_for(name))
        self.assertEqual(logos.logo_for("T3 · sample"), "t3")
        self.assertEqual(logos.logo_for("T3 Code (Beta)"), "t3")
        self.assertEqual(logos.logo_for("Google Antigravity"), "antigravity-color")
        self.assertEqual(logos.logo_for("OPENAI-CODEX"), "codex-color")
        self.assertEqual(logos.logo_for("github_copilot_cli"), "githubcopilot")
        self.assertEqual(logos.logo_for("Insomnia for macOS"), "insomnia")
        self.assertIsNone(logos.logo_for("Kong Insomnia"))
        self.assertIsNone(logos.logo_for("Sample editor"))
        self.assertIsNone(logos.logo_for("Amp controller"))
        self.assertIsNone(logos.logo_for("openai"))

    def test_assets_local_and_identifiable(self):
        self.assertEqual(
            set(logos.APPS), {p.stem for p in logos.DIRECTORY.glob("*.svg")}
        )
        for stem, aliases in logos.APPS.items():
            with self.subTest(stem=stem):
                for name in aliases:
                    self.assertEqual(logos.logo_for(name), stem)
                svg = (logos.DIRECTORY / (stem + ".svg")).read_text(encoding="utf-8")
                self.assertNotRegex(
                    svg,
                    r"(?i)<script|<image|<foreignObject|href\s*=|\son[a-z]+=|url\([^#]",
                )
                self.assertIn("viewBox", ElementTree.fromstring(svg).attrib)

    def test_recap_bundles_only_used_artwork_with_no_provider_guess(self):
        data = {
            "rows": [
                ["2026-01-09", 1, app, "Codex", 2]
                for app in [
                    "Unknown tool",
                    "Claude Code",
                    "Claude.ai",
                    "Claude Code",
                    "T3 · personal-label",
                ]
            ],
            "moments": [],
        }
        assets = logos.bundle(data)
        self.assertEqual(set(assets), {"claude-color", "t3"})
        self.assertEqual(assets["claude-color"]["rows"], [1, 2])
        self.assertNotIn("personal-label", str(assets))
        self.assertEqual(
            base64.b64decode(assets["t3"]["svg"]),
            (logos.DIRECTORY / "t3.svg").read_bytes(),
        )

    def test_punchline_app_is_an_explicit_editorial_choice(self):
        event = record(
            datetime(2026, 2, 2, tzinfo=timezone.utc),
            "Editor",
            "Ask OpenCode to ask me.",
            "a",
        )
        pick = {
            "events": [event["id"]],
            "title": "A question.",
            "setup": "I wanted a second opinion.",
            "quote": event["text"],
            "art": "laptop",
        }
        self.assertNotIn("reveal_logo", verify([event], [pick])[0])
        pick["reveal_logo"] = "OpenCode"
        cards = verify([event], [pick])
        self.assertEqual(cards[0]["trace"][0][1], "Editor")
        assets = logos.bundle(
            {"rows": [["2026-01-01", 1, "Editor", "Unknown", 1]], "moments": cards}
        )
        self.assertEqual(assets["opencode"]["rows"], [])
        self.assertEqual(assets["opencode"]["reveals"], [0])
        for name in ["Claude", "../unrelated", "Unrecognized", None]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                verify([event], [{**pick, "reveal_logo": name}])
        self.assertIsNone(
            logos.reveal_id({"reveal_logo": "Amp", "punchline": "A sample."})
        )


if __name__ == "__main__":
    unittest.main()
