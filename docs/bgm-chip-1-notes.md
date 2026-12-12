# bgm-chip-1 — PR 說明（開 PR 時可直接貼）

只改 `src/game/audio.ts`。無 `[deploy]`。

## 主體第 1–8 點 → function

| 點 | 要求 | 實作 |
|----|------|------|
| 1 | 主旋律 25% 脈衝波、單音 | `scheduleSong` → `voice(..., 'pulse25', …)`；拎走舊嘅八度 soft-echo 第二聲 |
| 2 | 副旋律 12.5% 脈衝 | `scheduleSong` → `voice(..., 'pulse12', …, SUB_GAIN)` |
| 3 | triangle 跳音低音 | `scheduleSong` bass：`staccato = stepDur×0.55` + `decay`；唔再有 `stepDur×7.5` 長音低音 |
| 4 | 白噪音 hi-hat／snare + triangle kick | `drum`：kick 改 `triangle`；hat／snare 白噪音 band/highpass |
| 5 | 拎走 musicBus echo | `bus`：只 dry `GainNode → master`，刪 delay／feedback／wet |
| 6 | 全部歌快 15% | `TEMPO_SCALE = 1.15`；`stepDur = 60/(bpm×1.15)/4` |
| 7 | （單音／乾淨）唔再疊 soft echo 層 | 同 §1：刪 `scheduleSong` 入面 octave-down delayed triangle |
| 8 | 主旋律保持最大聲 | `LEAD_GAIN=0.09`；`SUB_GAIN=LEAD×0.55`；pad 仍受 `PAD_PEAK_CAP`（追加2）限制 |

## 追加1

| 項 | 實作 |
|----|------|
| 每首和弦進行 | 見下表；資料喺 `SONGS[*].chords` |
| 1/32 琶音 | `scheduleSong`：每個 16th step 排 2 粒 `pulse12`（`half = stepDur/2`），`arpBars` 控制 |
| 副歌低三度 | `diatonicHarmonyBelow`：以歌首和弦定調（大／小調音階），旋律音沿音階向下數兩級＝音階內三度（大三或小三）；若嗰粒音唔喺當前和弦三和弦，改用音階內低六度（向下五級） |

## 追加2（已做，保留）

| 項 | Function |
|----|----------|
| 3 條墊底長音（根△−8ve／三度□／五度□、10ms 交接、vibrato、副歌+10%、峰值 cap） | `padVoice` + `scheduleChordPad` |

## 每首歌和弦（寫入 BPM → 實際 = ×1.15）

| Song | BPM→實際 | Chords |
|------|----------|--------|
| title | 100→115 | D G Bm A D G Em A |
| stage1 | 120→138 | D Bm G A D Bm Em A Bm F#m G A |
| ambush | 138→159 | Bm Bm G F# Bm Bm G A Em Bm C F# |
| stage2 | 112→129 | Em Em C B Em Em Am B C D Bm Em |
| boss2 | 150→172 | Cm Cm Ab Bb Cm Cm Ab G Fm Cm Ab G |
| stage3 | 92→106 | Dm Dm Bb A Dm Gm A A Bb C A Dm |
| boss3 | 138→159 | Gm Gm Eb D Gm Cm D D Eb F D Gm |
| stage4 | 100→115 | Fm Db Eb Cm Fm Ab Bb Cm |
| boss4 | 144→166 | Cm Cm Ab Bb Cm Gm Ab Bb Fm Cm Ab Bb |
| stage5 | 128→147 | Cm Ab Bb Gm Cm Fm Gm Bb |
| boss5 | 150→172 | Cm Cm Ab Bb Gm Gm Ab Bb Fm Cm Gm Bb |
| mall | 104→120 | Dm Bb F C Dm Gm A Dm |
| exhibit | 94→108 | Cm Ab Eb Bb Cm Fm G Cm |
| mallboss | 144→166 | Dm Dm Bb A Gm Dm Bb A |
| sad | 72→83 | Am F C G Am F E E |
| story | 92→106 | F C Dm Bb F C Bb C |
| victory | 132→152 | D G A D Bm G A D |
| ending | 72→83 | D G Bm A D G Em A |
