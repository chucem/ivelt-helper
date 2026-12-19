[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/ahidenbhdkloaingggdcijofobjboopi?label=Chrome%20Web%20Store%20Version&style=flat-square&color=66bb6a)](https://chromewebstore.google.com/detail/ivelt-helper-v2/ahidenbhdkloaingggdcijofobjboopi)
[![Edge Add-ons](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fmicrosoftedge.microsoft.com%2Faddons%2Fgetproductdetailsbycrxid%2Fhnklcnfpeamfiflmpnmjphigmbjoeknc&query=%24.version&prefix=v&label=Edge%20Add-ons%20Version&style=flat-square&color=0078d4)](https://microsoftedge.microsoft.com/addons/detail/ivelt-helper-v2/hnklcnfpeamfiflmpnmjphigmbjoeknc)
[![GitHub release (latest by date)](https://img.shields.io/github/v/release/chucem/ivelt-helper?label=GitHub%20Release%20Version&style=flat-square&color=42a5f5)](https://github.com/chucem/ivelt-helper/releases/latest/)
![Chrome Web Store](https://img.shields.io/chrome-web-store/users/ahidenbhdkloaingggdcijofobjboopi?label=Users&style=flat-square&color=9575cd)

**English** | [אידיש](README.yi.md)

# iVelt Helper v2
A Chrome extension that adds shortcuts, notifications and other usability improvements to the [אייוועלט](https://www.ivelt.com/forum/) forum.

Most features can be turned on or off on the extension's settings page (right-click the toolbar icon → **Options**).

## Features

### Keyboard shortcuts
| Keys | Action |
| --- | --- |
| <kbd>→</kbd> / <kbd>←</kbd> | Previous / next page in a topic |
| <kbd>↑</kbd> / <kbd>↓</kbd> | Jump to the top / bottom of the page (can be turned off) |
| <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | Submit the post |
| <kbd>Alt</kbd>+<kbd>v</kbd> | Preview the post (quick reply and full editor) |
| <kbd>Alt</kbd>+<kbd>a</kbd> | Go to אקטיווע אשכולות (active topics) |
| <kbd>Alt</kbd>+<kbd>h</kbd> | Go to the home page (board index) |
| <kbd>Alt</kbd>+<kbd>n</kbd> | Open the notifications list |
| <kbd>Alt</kbd>+<kbd>m</kbd> | Open the next unread notification |

### Post buttons
Extra buttons next to the regular quote button on every post:
* **Delete your response** – off by default; turn it on in Settings → קליקן און קיבאורד. Adds a button beside Edit on your own editable posts. Opens the normal edit page with the message replaced by `.`; click **Send** to save it. The subject and attachments are kept.
* **Quote last only** – for posts with nested quotes, quote just the last reply.
* **Quote a selection** – select some words in a post and that post's ציטיר button turns into "ציטיר אנגעצייכנט" (with another icon); clicking it adds just those words as a quote, where your cursor is in the reply. Optionally it then jumps down to the reply box, ready to type after the quote. On a phone (or zoomed in) it works from the post's ⋯ menu too. It works in private messages as well: reading one, its ציטיר opens the new message with only the selected words quoted. Selected words with links, bold, colors, smilies or pictures are quoted with them, from the post's own BBCode.
* **Mention** (דערמאן) – insert an empty quote so the poster gets a notification (optionally copies it to the clipboard instead).
* **Quote in another topic** – copy the post as a quote to paste in a different topic. It starts with the "קעפל: <topic>" link to the quoted post; or choose a מקור link at the end, both, or none. Optionally with its images, also the ones attached at the bottom.
* **Who liked** – a small arrow on the like button opens the list of who liked the post, each name a link to their profile.
* **Quote in the comments topic** – for topics that have a linked קאמענטארן topic, open a reply there with the post already quoted. A topic that isn't in the list works too when it links to its comments topic itself (in its first post, or in the writer's signature).
* **Copy post link** – a plain click on the small post icon next to the author's name copies the post's link instead of opening it; <kbd>Shift</kbd>+click copies it as a "קעפל: <topic>" link, ready to paste in a reply. Right-click and long-press work as before.
* **Copy topic link** – in a topic, a click on its title copies a "קעפל: <topic>" link to it, or only the address (a setting); <kbd>Shift</kbd>+click copies the other one, and <kbd>Ctrl</kbd>+click opens it as before.
* **Profile card** – resting the mouse on a username (an author, a name in a quote, a mention) opens a card with everything their profile shows: avatar, online, rank, profile fields, contact links, statistics and signature. The mouse can move into the card to use its links.
* **Link preview** – resting the mouse on a link in a post or a signature shows where it goes: the topic's title, and for a link to a post also its writer and first words. Other sites show their name and logo (the logo from Google's logo service), and aren't loaded. The topic isn't opened, so it isn't marked read. Needs you to be signed in. Off by default; turn it on in the settings.
* **Double-click to like** – double-clicking a post (not on its words) likes it, with a small 👍 where you clicked. It never takes a like away. Off by default; turn it on in the settings.
* Option to keep the post buttons visible while scrolling through a long post.
* Option to keep the top bar (quick links, notifications and search) at the top while scrolling. With it, an option to also keep the topic's title and its buttons (reply, pages, and "first unread • N replies") as a third row under it, once you scroll past them, with a button to search this topic (on a wide screen). The second row (where you are, the forums) can be left out, so only the top bar stays.
* In a locked topic, where the forum has no quote button, these buttons still show, and quoting in another topic or in the comments topic works there too.

### Notifications
* Toolbar badge with your unread notification count, and optional browser notifications, even when אייוועלט isn't open.
* Alert when new replies arrive in the topic you're reading, with a reload button.
* Separate notification bells for quotes, thanks, mentions and private messages (ציטירט / באדאנקט / דערמאנט), grouped together; choose which kinds get their own bell. Older unread notifications that aren't in the bells show in a grey "+N", or, if you prefer, are counted in the general bell. Optionally, each bell gets a "mark read" link for all unread notifications of its kind, older ones too (it asks first, saying how many).
* Button to hide read notifications on the notifications page.
* **Mark read by kind** on the notifications page: next to "mark all read", a link for each kind with unread notifications (liked, quoted, mentioned, replies, private messages), with how many, marks only that kind read, also the ones on other pages.
* Confirmation before "mark all as read", so it isn't clicked by accident.
* A mention (@name) in a post links to that user's profile. It goes by the user's ID, so it stays right when the mention's text was edited or the user was renamed, and a mention inside a quote is linked too. This can be turned off, and then it goes by name (no link in a quote). The by-ID lookup needs you to be signed in and loads a page in the background when the mouse reaches a mention or a quote with one.
* The mention list (typing @name) stays open past a space, so `@first last` narrows a common name down. A short name crowded out of the list by longer names that contain it (like `@ייבי`) comes up first once you type a space after it: then it's looked up once on the member list.

### Writing posts
* Warning before leaving a page with an unsent post.
* **Drafts**: what you type in the reply box (quick reply or full editor) is kept as you type, so a crash or a closed tab doesn't lose it; the next time the same reply box opens, a bar shows when it was kept and its first lines, and offers to bring it back. Only sending the post drops the draft.
* **Image Resizer** on the post editor: images that are too big for an attachment are shrunk automatically, whether they are picked, dropped or pasted.
* **Paste images** straight into a post (like in Gmail): the image is attached and placed inline where you pasted it. This is a separate setting, so pasting can be on with the resizer off.
* Pack a whole folder into a single ZIP attachment (drop it on the editor, or use the **Folder → ZIP** button).
* **Google Drive / Dropbox upload**: shows which account it will use, then uploads files to a folder in your own Google Drive (or `Apps/iVelt Helper` in your Dropbox), makes them viewable by anyone with the link, and inserts the link into the post. It works in private messages too. Files can be dragged straight onto the Google Drive / Dropbox button, and optionally a video dragged into the post goes there too (in a private message, pictures as well). A ring shows how much is really up, with a button to cancel; if the connection drops, it waits and goes on from where it stopped. A link under the account opens the upload folder. Dropbox is a separate setting. When an attachment is too big, or a kind the forum doesn't take, the Google Drive / Dropbox button shows right in the forum's error box.
* Quoting a post in a private message keeps its @mentions, as profile links that look like a mention.
* **Undo and redo** while writing (<kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd>), also after the BBCode buttons, with two buttons at the top of the editor (can be turned off).
* The editor opens on the **Attachments** tab instead of **Options**, so adding a file is one click (can be turned off).

### Reading posts
* **Spoiler polish**: the spoiled words are covered with moving dust right where they are (so a couple of spoiled words stay in the middle of their line), and pictures are blurred with sparkling dots over them. A long spoiler shows only its first three lines. One click reveals it and opens it to its full height, and a "▲" button under it covers it again. Printed spoilers come out open. Off by default; turn it on in the settings.

### On a phone
* The search icon opens a search box right there, with Google search and a button to the advanced search.
* The buttons above the reply box are bigger and in even lines, and the link button opens the window to add a link.
* Quotes inside quotes have no space at the sides, so deep quotes aren't squeezed into a narrow column (can be turned off).
* The Google Drive / Dropbox menu opens as a panel at the bottom of the screen.

### Color themes
* 16 light and dark color themes for the forum, which the toolbar popup and the settings page follow too. Pick one in the **Colors** tab of the settings.
* Make your own theme from any of them, and share it: copy its colors, or paste colors someone else shared.

### More than one account
* Stay signed in to several forum accounts and switch between them from the toolbar popup, with each account's name and picture. Tabs with a post being written aren't reloaded; optionally only the tab you switched in reloads, and the others show a bar with a reload button. Adding an account ticks "remember me" on the sign-in page, and signing in again fills in the name. Off by default; turn it on in the settings.

### Settings
* Keep the settings and colors the same on all your computers, through the browser's sync (Google Drive / Dropbox accounts stay on each computer).
* The settings page shows the extension's version, where it was installed from (Chrome Web Store, Edge Add-ons or GitHub), and whether a newer version is out.
* Shows when the list of comments topics was last updated.
* A button to reset all the settings.
* The settings are in groups, each in its own box, with a search box at the top and a "ניי" tag on the new ones. "וואס איז ניי?" by the version shows what's new again, and each line there about a setting opens the settings right at it.

### Other
* Google search within the current topic, or across the whole site.
* **Titles open the first unread post**: in a list of topics, clicking the title of a topic with unread posts opens it at the first unread post instead of the first page, also in your bookmarks and subscribed topics (can be turned off).
* Print several pages, or a whole topic, at once (forked from [bookmarkify.it/47839](https://bookmarkify.it/47839)). Optionally with who liked each post, or only how many.
* Toolbar popup with quick links (home page, inbox, active topics), quick sign-in, and emergency sign-out. Optionally, the quick links open in the current tab when it's already on the forum.

## Install from the Chrome Web Store
1. Open the **[Chrome Web Store](https://chromewebstore.google.com/detail/ivelt-helper-v2/ahidenbhdkloaingggdcijofobjboopi)** page.
   <sub>Using Microsoft Edge? Install from **[Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/ivelt-helper-v2/hnklcnfpeamfiflmpnmjphigmbjoeknc)** instead.</sub>
2. Click **Add to Chrome** and confirm **Add extension**.
3. Pin **iVelt Helper** to the toolbar so you can see the notification badge.

## Install from GitHub (manual install)
1. Download **ivelt-helper-x.x.x.zip** from the _Assets_ of the latest release on the **[Releases page](https://github.com/chucem/ivelt-helper/releases/latest/)**.
2. Extract it to an **ivelt-helper-x.x.x** folder and move it somewhere permanent. Chrome runs the extension from this folder, so it has to stay in the same place.
3. Open `chrome://extensions/`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked**, select the **ivelt-helper-x.x.x** folder, and click **Select Folder**.

## Building
`build.bat` zips the `extension` folder into `dist/ivelt-helper-<version>.zip` (requires [7-Zip](https://www.7-zip.org/) on the `PATH`).

## Releasing
1. Bump `version` in `extension/manifest.json` and merge it to `master`. The [Release workflow](.github/workflows/release.yml) then tags the merge as `v<version>`, builds the zip and creates the GitHub release with it attached.
2. To publish to the stores, go to **Actions → Store upload → Run workflow**, pick the release (blank = latest) and the store. The [Store upload workflow](.github/workflows/store-upload.yml) uploads that release's zip and, unless you uncheck it, submits it for review.

The store upload needs these repository secrets: `CWS_SERVICE_ACCOUNT_KEY` (a Google Cloud service account JSON key) and `CWS_PUBLISHER_ID` for the Chrome Web Store, and `EDGE_PRODUCT_ID`, `EDGE_CLIENT_ID`, `EDGE_API_KEY` for Edge Add-ons.

## Website and privacy policy
The extension's [website](https://ivelthelper.com/) and [privacy policy](https://ivelthelper.com/privacy) live in the [ivelthelper.com](https://github.com/chucem/ivelthelper.com) repo.

## Credits
Made by members of אייוועלט; the full list is on the extension's settings page.
