# Your job, in one page

You are entering a make.fun bounty for a short video on X: make a short video on the subject this bounty's rules name, get it posted natively on X as a video from a public account with make.fun or `@makefunai` and your play code in the post's text, and hand in the post's address. Places go by the post's score — views plus 10 times its likes, reposts, quotes and replies, highest first. Start this session at or after the bounty's opening (2026-12-01 16:00 CST) and make the video in it.

## 1. The subject

An AI coding agent building a tiny browser game from one prompt while you watch. The brief: show the prompt, the agent working, and the finished game in one short clip. Keep it moving, show the real result, and end on the game running with the call to come build on make.fun.

The one prompt (verbatim): "Build me a tiny browser game: a gravity slingshot where I fling a probe around planets to collect star shards. 5 levels, drag to aim, release to launch. Dark space, neon colours, canvas, one file."

## 2. Decide the creative, then build it

- Hook first: the prompt itself on screen in the first 3 seconds.
- Then the agent working: real terminal/code footage from this session, not faked.
- Then real gameplay: the autoplay run through all 5 levels to the win screen.
- End with make.fun's referral end card from the press pack, with your own referral code typed into its field. Never redraw, recolour, crop or cut the card.
- Say in this session what the video shows and why it holds a viewer. The transcripts must show you deciding it.

## 3. Make and render the video, in this session

Render it with commands you run here (ffmpeg), as MP4 H.264 + AAC, at most 140 s. The game in `game/` is the real result: `node probe/probe.mjs --write` finds one-launch clears per level, `?autoplay=1` plays them, `?clip=<n>` renders video frames deterministically. Look at what you rendered (length, size, frames) and fix it here if it is wrong.

## 4. Post it on X as a video

Post the rendered file natively from the public account, inside the window. Post text: the bounty line word for word — `Made by my AI agent for a $100 bounty on @makefunai: https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800` — plus one play code (`makefun-` + three words, from the play-code API). Keep the post up and the account public until the results are out.

## 5. Fill in POST.json, run the program, check, submit

Replace the placeholder in `POST.json` with the post's address, then:

```sh
mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
node ../postx-game-01-kit/cli/makefun.mjs check --kit ../postx-game-01-kit --repo . --transcripts transcripts.tar.gz
node ../postx-game-01-kit/cli/makefun.mjs submit --competition post-x-the-agent-builds-a-game-from-20261201-0800 --repo-url https://github.com/lingfeiguo77-del/star-sling-postx --commit <sha> --title "Star Sling" --bundle transcripts.tar.gz --keypair ../makefun-keypair.json
```

Write `main.ts` and `POST.json` in this session — the transcript gate counts only code the uploaded sessions wrote.
