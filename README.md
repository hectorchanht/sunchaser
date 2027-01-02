# Sun Chaser

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall 系列（玉降系列）** — Sun Chaser 是 JadeFall 系列其中一作（系列名在前，遊戲名在後：`JadeFall 系列 — 逐日 Sun Chaser`）。共用的 canon、核心怪物／元素、art bible 及 pixel-fx 均存放於系列層級，不在本 repo。

https://sunchaser.dawnstudio.app/ 的線上網站檔案 — 本 repo 即 deploy 來源。

**Pipeline（自 2026-11-30 起，G1）：** Cloudflare Pages 已透過 git 連接本 repo；每次 push 到 `main` 即自動 deploy。要發佈新 build：匯出 artifact，把檔案寫入本機 dist mirror，然後以下列指令 push

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py sunchaser <dist-dir> "<message>"

切勿直接上傳到此 project（git 連接的 project 會拒絕 pages-deploy-dir.py）。
Baseline commit = 2026-11-30 線上網站的 snapshot，逐 byte 相同。

**Icon law（2026-12-25，conv-1771）：** 開始、遊玩、暫停及結算畫面只顯示 glyph + 數字；文字在該處為 `aria-label`，並印於「玩法」／「紀錄」／「設定」分頁。Glyph 取自共用的 [Dawn Glyph Lib](https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js)：markup 寫 `data-g="<glyph id>" data-ia="<string key>"`，由 `labelIcons()` 填入兩者。新 glyph 先加入該 lib，絕不在此自行繪製。若 lib 無法載入，則改為顯示文字。測試：`node tests/icon-law.test.mjs [--live]`。

**主題（canon conv-742）：** 首次開啟為 dark，設定內可切換 cream light theme，選擇存於 `dawn-theme`（共用 [@dawn-studio/theme](https://dawnstudio.app/lib/dawn-theme/v1/dawn-theme.js)）。場景、HUD 及操作鍵在兩個 theme 皆為 dark。測試：`node tests/theme.test.mjs`。

**Buttons（canon conv-676）：** 單一來源，即 `index.html` 內的 `.btn` 區塊。`.btn` 為青銅色 HUD button；另加一種顏色（`-gold`、`-dim`、`-jade`、`-alert`）及一種形狀（`-bar`、`-field`、`-square`、`-seg`、`-round`、`-wide`、`-price`）。各畫面只安放 button，不另上色。測試：`node tests/buttons.test.mjs [--live]`。

**Popup（canon conv-679）：** 暫停牌及「紀錄」／「玩法」／「設定」分頁，在牌外按下並放開即關閉，經 `OVERLAY_CLOSE`（`index.html`）呼叫其自身按鈕所用 function。標題及結算須作答，故標 `data-must-answer`。測試：`node tests/popup.test.mjs [--live]`。

**難度選擇：** 原生 radio，外觀取自共用 kit 的 `dc-segmented`（以 URL 載入 [dawn-components](https://dawnstudio.app/lib/dawn-components/v2/components.css)），方向鍵即可選擇；kit 載入失敗時仍可點按。測試：`node tests/kit-controls.test.mjs [--live]`，CI 每次 push 均執行。

**首課：** 未有紀錄的玩家，開局學跳，洪水首次近至 `FLOOD_NEAR` 米才學疾走，體力首次剩一半才學執玉，經共用 [dawn-teach](https://dawnstudio.app/lib/dawn-teach/v1/dawn-teach.js) 提示。提示顯示期間，洪水至少相距 `TEACH_GAP` 米，與提示所印數字相同。測試：`tests/first-lesson.test.mjs`。
