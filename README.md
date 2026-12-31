# Shorts Maker

Makes 3D cartoon "Could this armor stop this weapon?" shorts (1080x1920, about 50-60 s) in your browser.
Nothing to install.

1. Open the page in Chrome or Edge on a PC.
2. Pick a video and press **Make video**. The first time also downloads the voice.
3. Keep the tab open until it says Done, then press **Download video**.
4. Post it yourself, or let the Actions run post it (see Auto posting).

`matchups.json` holds the 8 scripts. Each has 14 lines, one per shot.
armor: plate or chainmail. weapon: sword, mace, arrow, bullet. outcome: stops, bruise or through.

The 3D code is adapted from an MIT-licensed animation kit (`engine/LICENSE`).

## Install it as an app
Open the page in Chrome or Edge and press the install icon in the address bar.
It opens in its own window and lists the videos the auto maker finished.

## Make a video without using your PC
1. Open the **Actions** tab, choose **Make video**, then **Run workflow**, pick a video and press the green button.
2. Wait for the green tick (it can take up to an hour).
3. Open **Releases** > **My videos** and click the .mp4 to download it.

Every 4 hours it also makes a video by itself. With the key below, the AI invents a new topic,
script and simple 3D scenes each time. Without it, it works through the 8 written videos.

## AI scripts (Groq, free)
1. **Settings** > **Secrets and variables** > **Actions** > **New repository secret**.
2. Name: `GROQ_API_KEY`. Secret: your Groq key. Never put the key in a file.
3. **Actions** > **Make video** > **Run workflow** > pick `ai-new`.

Read or watch an AI video before posting it, because the AI can get facts wrong.

## Auto posting
Add these under **Settings** > **Secrets and variables** > **Actions**. A platform with no secrets is skipped.

**YouTube:** `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`
1. In Google Cloud, enable **YouTube Data API v3** and make an OAuth client of type **Web application**
   with redirect URI `https://developers.google.com/oauthplayground`.
2. Set the OAuth consent screen to **In production**. In Testing, the refresh token dies after 7 days.
3. In the OAuth Playground, open the gear, tick **Use your own OAuth credentials**, authorize the scope
   `https://www.googleapis.com/auth/youtube.upload`, and copy the refresh token.

Until your Google project passes the YouTube API audit, every upload is locked as private.

**Instagram:** `IG_USER_ID`, `IG_ACCESS_TOKEN`
You need a professional Instagram account linked to a Facebook Page, and a Meta app with Facebook Login for Business.
Use the Page access token made from a long-lived user token, with `instagram_basic` and `instagram_content_publish`.
