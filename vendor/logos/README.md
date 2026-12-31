# App logos

Sleep Wrapped includes 37 local SVGs. The recap embeds the ones it needs and works offline. The code matches the app on each record using [the alias list](../../logos.py). A custom app without a match keeps its name. The model provider never determines the icon.

<img src="gallery.png" width="720" alt="All 37 icons, from Amp to Windsurf, as they appear on the video tiles">

## Using a logo in a story

A prompt sent through one app can be about another. The app that received the prompt keeps the credit. When the exact quote names a product and its icon helps the joke, the editor can set `reveal_logo` to that product's name. A quote like “Ask OpenCode to ask me.” could use `"reveal_logo": "OpenCode"`. For the laptop illustration the mark appears on the screen when the lid opens. Other drawings get a small badge. This choice never affects the counts.

Pick a mark only when the context identifies the product. For instance, the eye icon here belongs to the Insomnia macOS utility. Omit the field when the name could mean something else. [Video controls](../../README.md#make-another-cut) can hide all icons.

## Artwork and notices

| Files | Source | Notice |
| --- | --- | --- |
| [amp.svg](amp.svg) | [Amp press kit](https://ampcode.com/press-kit) · [App icon](https://ampcode.com/app-icon.svg) | Amp brand asset |
| [devin.svg](devin.svg) | [Devin brand kit](https://devin.ai/brand) · [Symbol](https://devin.ai/assets/brand/logos/devin/Devin_Symbol.svg) | Cognition brand asset |
| [t3.svg](t3.svg) | [T3 Code documentation logo](https://github.com/pingdotgg/t3code/blob/4d64be3f18a5f1497c3848f3ed7e0501983e40ab/apps/docs/public/logo.svg) | [MIT](LICENSE-T3) |
| [insomnia.svg](insomnia.svg) | [Krish Garg’s Insomnia for macOS](https://github.com/krishhgg/Insomnia/blob/3f474ff22e25d32d1789b0d23784551a225d5040/docs/assets/eye-open.svg) | [MIT](LICENSE-Insomnia) |
| Other 33 SVGs | [Lobe Icons](https://github.com/lobehub/lobe-icons) · [@lobehub/icons-static-svg 1.107.0](https://www.npmjs.com/package/@lobehub/icons-static-svg/v/1.107.0) under `icons/`, with their original filenames | [MIT](LICENSE-LobeHub) |

The names and trademarks belong to their respective owners. They identify the products used or mentioned in a story. No sponsorship or endorsement is implied.

## Adding a mark

Use a self-contained SVG with a viewBox, no scripts and no external resources. Add its filename stem and unambiguous aliases to `APPS` in [logos.py](../../logos.py). Record the source and license here and include any required notices in [wrapped.py](../../wrapped.py). Run `python3 -m unittest` and check a fictional recap in the browser. A new icon does not require a new history reader.
