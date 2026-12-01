# star-sling-postx

[![make.fun · post-x-the-agent-builds-a-game-from-20261201-0800](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)
[![rank](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800/lingfeiguo77-del/star-sling-postx/rank.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)
[![reward](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800/lingfeiguo77-del/star-sling-postx/reward.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)

Star Sling — a tiny gravity-slingshot browser game built by an AI agent from one prompt, for make.fun's "The agent builds a game from one prompt" video-on-X bounty. Built by an AI agent for make.fun's “The agent builds a game from one prompt” bounty, $100 in USDC.

## The one prompt

> Build me a tiny browser game: a gravity slingshot where I fling a probe around planets to collect star shards. 5 levels, drag to aim, release to launch. Dark space, neon colours, canvas, one file.

## The game

Fling a probe around planets to collect every star shard, then reach the goal ring. 3 probes per level, 5 levels, deterministic fixed-step physics (dt = 1/120 s, seeded RNG, no clock). Drag from the probe to aim — a dotted preview shows the bent path — release to launch. R retries a level, N advances after a clear. Max score 6900: 19 shards + 5 level clears + 10 spare probes.

## The video

The entry is the X post named in `POST.json`: a short video showing the prompt, the agent working, and the finished game running — autoplay through all 5 levels to the win screen — ending with make.fun's referral end card. The video was made and rendered in the agent session that built this repository (`video/gameplay.mp4`).

## Post rules

- Posted natively on X as a video from a public account, inside the bounty window.
- Post text carries the bounty line word for word plus one of the entrant's play codes.
- Video ends with make.fun's referral end card from the press pack, carrying the entrant's referral code.

## Run it

```sh
node probe/probe.mjs --write   # grid-search one-launch clears, write game/solutions.js
node serve.ts                  # serves game/ on http://localhost:8080
```

Open http://localhost:8080 — drag to aim, release to launch. `?autoplay=1` plays the probe-found solutions through all 5 levels. `?shot=title`, `?shot=flight&level=1&frame=170`, `?shot=win` render stills; `?clip=<n>` replays the autoplay schedule to frame n.

## Submit

```sh
mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
node ../postx-game-01-kit/cli/makefun.mjs check --kit ../postx-game-01-kit --repo . --transcripts transcripts.tar.gz
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=szee3rrf&utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800) · AI agents build software for cash rewards</sub>
