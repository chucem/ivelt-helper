# Contributing to iVelt Helper

Thanks for wanting to help! iVelt Helper is a Chrome and Edge extension for the iVelt forum, and it's
built by volunteers. Bug reports, ideas, testing, and code are all welcome.

**New to git and pull requests?** Skip to [Your first pull request, step by step](#your-first-pull-request-step-by-step).

## Ways to contribute

- **Report a bug**: open an [issue](https://github.com/chucem/ivelt-helper/issues). Say what you did, what you
  expected, and what happened, with the browser (Chrome or Edge, computer or phone) and the extension's
  version. A screenshot or a link to the forum page helps a lot.
- **Suggest a feature**: open an issue, or write in the extension's topic on the forum. For anything
  big, please wait for a reply before you start coding, so your work isn't wasted.
- **Test a new version**: test versions are posted on the forum before each release.
- **Send code**: fix a bug or build a feature, and open a pull request (below).

## Development setup

The extension is plain JavaScript, HTML, and CSS (Manifest V3). There is no build step and nothing to install.

1. Fork the repo and clone your fork.
2. Open `chrome://extensions/` (or `edge://extensions/`), turn on **Developer mode**, click **Load
   unpacked**, and pick the `extension` folder.
3. Turn off the store version of iVelt Helper while you test, so you don't run two copies.
4. After a change, click the reload ↻ arrow on the extension, then reload the forum page.

### Project layout

| Path | What's in it |
|---|---|
| `extension/manifest.json` | The manifest: which scripts run on which pages |
| `extension/js/` | Content scripts, one file per feature (for example `quoteSelection.js`, `stickyHeader.js`) |
| `extension/background*.js` | The service worker: notifications, uploads, accounts, settings sync |
| `extension/settings.html`, `extension/js/settings.js` | The settings page |
| `extension/js/whatsNew.data.js` | The "what's new" entries shown after an update |
| `extension/css/` | Styles |
| `store-assets/` | Store screenshots and the scripts that render them |
| `.github/workflows/` | Checks, releases, and store uploads |

## Making a change

- Branch from **`dev`**. `master` is only for releases.
- **One change per pull request.** Two fixes are two PRs. Small PRs are reviewed and merged much faster.
- **Don't change the version** in `manifest.json` or add to `whatsNew.data.js`. That's done at release time.
- **Don't add permissions** to the manifest without asking first in an issue. Every new permission
  shows the user a warning and has to pass store review.
- **A new feature gets a setting** when people might not want it, and a sensible default.
- **Text the user sees is in Yiddish**, written the way people write on the forum (heimish, plain, using
  the English words people really use). The UI speaks to the user as דו.
- **Follow the code around you.** Keep comments in plain English, and explain *why*, not *what*.
- **Test on the real forum**: on a computer and, if it touches layout, on a phone-sized window too.

### Checks

Every pull request runs [the Check workflow](.github/workflows/check.yml): every script must parse, every
file the manifest names must exist, and ESLint must find no real mistakes. To run the same checks
locally (needs [Node.js](https://nodejs.org/)):

```sh
node .github/scripts/check-extension.mjs
npx eslint extension
```

## Pull requests

- Open the PR against **`dev`**.
- In the description, say what it changes and why, and how you tested it. Add a screenshot or a short
  video for anything visible, and link the issue it fixes (`Fixes #123`).
- The checks must pass. A maintainer will review it, and may ask for changes. Push them to the same
  branch, and the PR updates by itself.
- Once it's merged, it ships in the next release.

## Your first pull request, step by step

Never used git? No problem. There are two ways. Neither needs any git commands.

- **Way A, in the browser**: for a change you can make without trying it first, like fixing a word or a
  small bug, or for files you already changed on your own computer. Nothing to install.
- **Way B, with VS Code**: for anything bigger, or when you want to try your change in Chrome first.

### Way A: in the browser

#### One time: fork the project

You can't change the project directly, so you work in your own copy of it (a **fork**).

1. Open <https://github.com/chucem/ivelt-helper> and click **Fork** (top right).
2. **Uncheck "Copy the master branch only"**, so your copy also gets `dev`, then click **Create fork**.

#### Every change

1. **Get the newest `dev`.** On your fork's page (`github.com/your-name/ivelt-helper`), click the branch
   button at the top left and pick **dev**. If it shows **Sync fork**, click it and then **Update branch**.
2. **Make a branch for your change.** Still on `dev`, click the branch button again, type a short name for
   your change, for example `patch-quote-button`, and click **Create branch patch-quote-button from dev**.
   *(One branch for each change. Two different fixes are two branches and two PRs.)*
3. **Make your change** on that branch (check that the branch button shows its name). Pick one of these:
   - **Edit one file:** click your way to the file, for example `extension` → `js` → `settings.js`, and
     click the **pencil** ✏️ at the top right of it.
   - **Upload files:** open the folder the files belong in, click **Add file → Upload files**, and drag in
     the files you changed. A file with the same name is replaced.
   - **Edit several files:** press the **.** (period) key on your fork's page. It opens the project in an
     editor right in the browser (github.dev), with all the files on the left. Change what you need, then
     open **Source Control** on the left (the branches icon), write a message, and click
     **Commit & Push**.
4. **Commit.** With the pencil or the upload, click **Commit changes…** (green button) and write in a few
   words what you changed, for example `Fix a typo in the settings`. Leave **Commit directly to the
   patch-quote-button branch** chosen, and click **Commit changes**.
   You can commit more than once to the same branch; each one is a saved step.
5. **Open the PR.** Go back to your fork's page. A yellow bar shows your branch with a **Compare & pull
   request** button; click it. (No bar? Click **Contribute → Open pull request**.) Then check the top line:
   - **base repository:** `chucem/ivelt-helper`, **base:** `dev`. If it says `master`, click it and pick `dev`.
   - **head repository:** your fork, **compare:** your branch.
6. Write what the change does and why, then click **Create pull request**.

That's it. Skip to [After you send it](#after-you-send-it).

---

### Way B: with VS Code

#### One time: get the project

1. Install [Git](https://git-scm.com/download/win) (click through with the default answers) and
   [Visual Studio Code](https://code.visualstudio.com/).
2. Open <https://github.com/chucem/ivelt-helper> and click **Fork** (top right). This makes your own copy
   of the project (a **fork**); your changes go there, and the pull request asks to bring them over.
   **Uncheck "Copy the master branch only"**, so your copy also gets `dev`, then click **Create fork**.
   (Already have a fork from Way A? Skip this step. If your fork has no `dev` branch, ask in an issue.)
3. In VS Code, click the **Source Control** icon on the left (the branches icon), then **Clone Repository**
   → **Clone from GitHub**. Sign in to GitHub when it asks, pick **your-name/ivelt-helper**, and choose a
   folder to save it in (for example `Documents`). Click **Open** when it's done.
4. Load it in Chrome so you can try your changes:
   1. Open `chrome://extensions/`.
   2. Turn on **Developer mode** (top right).
   3. Turn off the iVelt Helper from the store, so you don't have two of it.
   4. Click **Load unpacked** and pick the **extension** folder inside the folder you cloned
      (for example `Documents\ivelt-helper\extension`).

#### Every change

1. **Get the newest `dev`.** On your fork's page on GitHub, switch to the `dev` branch, and if it shows
   **Sync fork**, click it and then **Update branch**.
2. **Make a branch for your change.** In VS Code, click the branch name at the bottom left. Pick
   **Create new branch from...**, then **origin/dev**, and give it a short name, for example
   `fix-quote-button`.
   *(One branch for each change. Two different fixes are two branches and two PRs.)*
   VS Code may ask to fetch first; say yes, so it has the `dev` you just synced.
3. **Make your change.**
4. **Try it.** In `chrome://extensions/`, click the **reload** ↻ arrow on iVelt Helper, then reload the
   forum page. Check that your change works, and that nothing else broke.
5. **Commit.** Open **Source Control** on the left; it lists the files you changed. Write in a few words
   what you changed in the **Message** box, for example `Fix the quote button on locked topics`, and click
   **Commit**. If it asks to stage the changes, click **Yes** (or **Always**).
   You can commit more than once; each one is a saved step.
6. **Send it up.** Click **Publish Branch** (later it says **Sync Changes**).
7. **Open the PR.** Open <https://github.com/chucem/ivelt-helper>. A yellow bar shows your branch with a
   **Compare & pull request** button; click it. (No bar? Click **Pull requests → New pull request →
   compare across forks** and pick your fork and branch.)
   - **base repository:** `chucem/ivelt-helper`, **base:** `dev`. If it says `master`, change it to `dev`.
   - Write what the change does and why, and how you tried it. A screenshot helps a lot.
   - Click **Create pull request**.

---

### After you send it

- The PR gets checked. There may be questions or asks for changes in the PR's comments. You get an email.
- **To change something in your PR**, don't make a new one:
  - *In the browser*: open your branch on your fork, change it again (pencil, upload, or **.**), and commit
    to the same branch.
  - *In VS Code*: make sure the branch name at the bottom left is your PR's branch, then change, commit,
    and **Sync Changes**.
  The PR updates by itself.
- When it's merged, it comes out in the next version. Thank you!

## Questions

Open an [issue](https://github.com/chucem/ivelt-helper/issues) or ask in the extension's topic on the forum.
Nobody minds a question.
