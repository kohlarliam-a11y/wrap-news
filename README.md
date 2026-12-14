# Daily Wrap: web edition

A free news page for a friend. It builds itself every morning and costs nothing.

- No API key, no Claude, no money. It can't spend anything because there's nothing to spend with.
- Stories are picked with the same free keyword picking the app uses when you don't tap "Use Claude".
- It shows headlines, a short snippet and the source. Every story links to the original article.
- It also shows "Coming up" (fixed regulation dates) and the topics being talked about this week.
- Search engines are told not to list it.

## Set it up (about 15 minutes, once)

**1. Make a GitHub account**
Go to github.com and sign up. The free plan is all you need.

**2. Make a repository** (a folder on GitHub)
- Click the **+** at the top right, then **New repository**.
- Name it something like `wrap-news`.
- Choose **Public**. (Free hosting needs public. Only the code and headlines are in it, nothing private.)
- Click **Create repository**.

**3. Upload the files**
- On the new page, click **uploading an existing file**.
- Open the unzipped `DailyWrap-Web` folder on your Mac.
- The `.github` folder is hidden on a Mac. In Finder, press **Cmd + Shift + .** (full stop) to show hidden files.
- Select everything in the folder: `.github`, `docs`, `build.mjs`, `config.json` and this `README.md`. Drag them all onto the GitHub page.
- Click **Commit changes**.
- Check the file list shows a `.github` folder. If it doesn't, see "If .github didn't upload" below.

**4. Turn on the website**
- Click **Settings** (top of the repository), then **Pages** in the left menu.
- Under **Build and deployment**, set Source to **Deploy from a branch**.
- Set Branch to **main** and the folder to **/docs**. Click **Save**.

**5. Build the first edition**
- Click the **Actions** tab. If it asks, click the green button to turn workflows on.
- Click **Build today's edition** on the left, then **Run workflow**, then the green **Run workflow** button.
- Wait about 2 minutes for a green tick.

**6. Get the link**
- Go back to **Settings → Pages**. The address is at the top, something like `https://yourname.github.io/wrap-news/`.
- Open it to check, then send it to your friend. On an iPhone they can tap Share → **Add to Home Screen** and it opens like an app.

After that it rebuilds itself every morning at about 5:40 (6:40 in summer). You don't need to do anything.

## If .github didn't upload

Make the file by hand instead:
1. In the repository, click **Add file → Create new file**.
2. In the name box, type exactly: `.github/workflows/daily.yml` (the slashes make the folders).
3. Open `daily.yml` from the zip in TextEdit, copy all of it, and paste it into the big box.
4. Click **Commit changes**.

## Changing what it searches for

Open `config.json` on GitHub, click the pencil icon, edit the `searches` list, then **Commit changes**. The next morning's edition uses the new list. To see the change straight away, run the workflow by hand (step 5).

Each search works like a Google search: `"stretch film"` in quotes means the exact phrase, and `OR` means either.

## Good to know

- **Who can see it:** anyone with the link. It isn't listed on Google, and it's only public headlines. If you ever want it locked to your friend's email address, Cloudflare Access can do that for free; ask Claude to set it up.
- **If a morning is missed:** GitHub occasionally delays scheduled runs. Run it by hand from the Actions tab.
- **If it ever stops updating:** check the Actions tab for a red cross and open it to see why. `docs/data/health.json` lists which sources worked on the last run.
- **Past editions:** the last 14 days are kept and linked at the bottom of the page.
