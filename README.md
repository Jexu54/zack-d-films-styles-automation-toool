# Shorts Maker

Makes 3D cartoon "Could this armor stop this weapon?" shorts (1080x1920, about 50-60 s) in your browser.
Nothing to install.

1. Open the page in Chrome or Edge on a PC.
2. Pick a video and press **Make video**. The first time also downloads the voice.
3. Keep the tab open until it says Done, then press **Download video**.
4. Post it to YouTube, TikTok and Instagram yourself.

`matchups.json` holds the 8 scripts. Each has 14 lines, one per shot.
armor: plate or chainmail. weapon: sword, mace, arrow, bullet. outcome: stops, bruise or through.

The 3D code is adapted from an MIT-licensed animation kit (`engine/LICENSE`).

## Make a video without using your PC
1. Open the **Actions** tab, choose **Make video**, then **Run workflow**, pick a video and press the green button.
2. Wait for the green tick (it can take up to an hour).
3. Open **Releases** > **My videos** and click the .mp4 to download it.

It also makes one new video by itself every day (about 8:30 AM India time) until all of them are made.
After that it keeps going with AI scripts, if the key below is added.

## AI scripts (Groq, free)
1. **Settings** > **Secrets and variables** > **Actions** > **New repository secret**.
2. Name: `GROQ_API_KEY`. Secret: your Groq key. Never put the key in a file.
3. **Actions** > **Make video** > **Run workflow** > pick `ai-new`.

Read or watch an AI video before posting it, because the AI can get facts wrong.
