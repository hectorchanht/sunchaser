# Sun Chaser

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall series (玉降系列)** — Sun Chaser is one entry in the JadeFall series (series name first, game name after: `JadeFall 系列 — 逐日 Sun Chaser`). Shared canon, core monsters/elements, art bible and pixel-fx live at series level, not in this repo.

Live site files for https://sunchaser.dawnstudio.app/ — this repo is the deploy source.

**Pipeline (since 2026-11-30, G1):** Cloudflare Pages is git-connected to this repo; every push to `main` auto-deploys. To ship a new build: export the artifact, write the files into the local dist mirror, then push with

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py sunchaser <dist-dir> "<message>"

Do NOT direct-upload this project (pages-deploy-dir.py is rejected on git-connected projects).
Baseline commit = byte-identical snapshot of the live site on 2026-11-30.

**Icon law (2026-12-25, conv-1771):** start, run, pause and settlement show glyph + number only; the words are `aria-label`s there and are printed in the 玩法 / 紀錄 / 設定 tabs. Glyphs come from the shared [Dawn Glyph Lib](https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js): markup says `data-g="<glyph id>" data-ia="<string key>"`, `labelIcons()` fills both. A new glyph is added to that lib first, never drawn here. If the lib does not load, the words show instead. Test: `node tests/icon-law.test.mjs [--live]`.

**Themes (canon conv-742):** dark opens first; the settings switch to a cream light theme, kept in `dawn-theme` through the shared [@dawn-studio/theme](https://dawnstudio.app/lib/dawn-theme/v1/dawn-theme.js). The scene, the HUD and the play controls are dark in both. Test: `node tests/theme.test.mjs`.

**Buttons (canon conv-676):** one source, the `.btn` block in `index.html`. `.btn` is the bronze HUD button; add one colour (`-gold`, `-dim`, `-jade`, `-alert`) and one shape (`-bar`, `-field`, `-square`, `-seg`, `-round`, `-wide`, `-price`). A view places a button, it never paints one. Test: `node tests/buttons.test.mjs [--live]`.

**Popups (canon conv-679):** the pause plaque and the Records / How to play / Settings tabs close on a press that starts and ends outside the plaque, through `OVERLAY_CLOSE` in `index.html`, which calls the function their own control uses. The title and the result must be answered and carry `data-must-answer`. Test: `node tests/popup.test.mjs [--live]`.

**Difficulty picker:** native radios in the shared kit's `dc-segmented` control ([dawn-components](https://dawnstudio.app/lib/dawn-components/v2/components.css), by URL), so the arrow keys pick a tier; if the kit does not load, a tap still works. Test: `node tests/kit-controls.test.mjs [--live]`, run by CI on every push.

**First lesson:** a player with no record learns the jump at the start, the dash the first time the flood is within `FLOOD_NEAR` metres and jade the first time stamina is half gone, through the shared [dawn-teach](https://dawnstudio.app/lib/dawn-teach/v1/dawn-teach.js). While a step shows, the flood stays at least `TEACH_GAP` metres away, the number the bar prints. Test: `tests/first-lesson.test.mjs`.
