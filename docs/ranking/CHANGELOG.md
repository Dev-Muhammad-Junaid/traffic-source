# Listing change log

One entry per store-listing change (name, summary, description, keywords, screenshots, category) for every product and store, Chrome Web Store and App Store alike. When a rank moves in the dashboard (Growth, ASO or Store tab), look here for the most recent change that went **live** before the move.

**How to add an entry**
- Use one entry per field, newest at the top, dated the day the change was prepared.
- Record the old value exactly as the store showed it, not as a repo file had it.
- Keep **Status** current: `prepared` (text and package ready, nothing sent) → `uploaded` (package or text saved in the store console) → `in review` (submitted) → `live` (the public listing shows it). Put a date on each step: the **Live** date is the one to compare rank movements against.
- In **Why**, link the research section or the decision behind the change.

Store rules this log is held to: Chrome Web Store name ≤ 75 characters, summary ≤ 132, and no keyword more than 5 times across name, summary and description ([research-extensions.md §1c](research-extensions.md#1c-exact-listing-rules-official)).

---

## 2026-12-18 · Chrome Web Store search renames (Distract 1.3.1, Smart Profiles 0.3.8)

Why: Chrome Web Store search ranks mainly on the words in the extension name. An 86-user extension holds #1 for "google account switcher" on title match alone, and both listings used bare brand names ([research-extensions.md §0](research-extensions.md#0-where-the-two-products-stand-today-observed-2026-12-18), [§1b](research-extensions.md#1b-factors-seen-in-practice-not-confirmed-by-google), [§5](research-extensions.md#5-rewrite-proposals-chrome-web-store)). Approved by the owner on 2026-12-18.

How each field changes: in the Chrome Web Store the **name** and the **summary** both come from the uploaded package (`manifest.json` `name` and `description`), so both go live only after a new version passes review. The **description** is edited on the dashboard's Store listing tab and is published with the same submission.

### Baseline before the change (CWS search, logged out, US English, first page, 2026-12-18)

| Query | Distract | Smart Profiles |
|---|---|---|
| distract | #3 | – |
| hide youtube shorts, block reels, hide reels, feed blocker, news feed blocker, instagram reels blocker, hide youtube comments, hide x trending | not in top 10 | – |
| instagram account switcher | – | #1 |
| linkedin page switcher | – | #5 |
| smart profiles switcher | – | #1 |
| account switcher, google account switcher, switch google accounts, multiple accounts, switch linkedin accounts, profile switcher | – | not in top 10 |

Users and ratings at that point: Distract 31 users, 5.0 (2 ratings); Smart Profiles 29 users, 5.0 (1 rating).

### Distract · Chrome Web Store · Name

| | |
|---|---|
| Product | Distract (CWS id `moeigibfnnfbflpaodpmgigndfkkgbjo`) |
| Field | Name (`manifest.json` `name`) |
| Old | `Distract` |
| New | `Distract: Hide YouTube Shorts, Reels & Feeds on X, Facebook, Instagram` (70/75) |
| Why | Title match decides the search bracket; this puts the exact phrase "Hide YouTube Shorts" plus Reels, Feeds and all four sites in the title, brand first ([§5a](research-extensions.md#5a-distract)) |
| Version | 1.3.0 → 1.3.1 |
| Change | [distract#9](https://github.com/Dev-Muhammad-Junaid/distract/pull/9) |
| Status | **prepared** 2026-12-18 · uploaded – · in review – · live – |
| Watch | hide youtube shorts, youtube shorts blocker, hide reels, instagram reels blocker, feed blocker, distract |

### Distract · Chrome Web Store · Summary

| | |
|---|---|
| Field | Summary (`manifest.json` `description`) |
| Old | `Click the parts of YouTube, X, Facebook and Instagram you don't want, and they're gone.` (87) |
| New | `Hide YouTube Shorts, Instagram & Facebook Reels, X trends and feeds. Click any part of the page to hide it; click again to undo.` (128/132) |
| Why | The summary shows on search cards and is the Google snippet; the old one used none of the searched terms ([§5a](research-extensions.md#5a-distract), [§7 R2](research-extensions.md#7-all-recommendations)) |
| Version | 1.3.1 (same upload as the name) |
| Change | [distract#9](https://github.com/Dev-Muhammad-Junaid/distract/pull/9) |
| Status | **prepared** 2026-12-18 · uploaded – · in review – · live – |

### Distract · Chrome Web Store · Description

| | |
|---|---|
| Field | Description (dashboard, Store listing tab) |
| Old (opening) | "Distract turns the page you're on into a simple map of blocks. Click a block and that part of the site disappears. Click it again and it comes back." |
| New (opening) | "Distract is a feed blocker and Shorts blocker for YouTube, X (Twitter), Facebook and Instagram. Remove YouTube Shorts, recommendations and comments, block Instagram and Facebook Reels and Stories, and hide X Trending and Who to follow without blocking the whole site." Then: "Open the popup and you see the page as a map of blocks…" |
| Rest | Per-site lists, how it works and the trademark line kept (now the 1.3.0 lists from the repo, which the live text lacked). "Live on X" became "Live", and the Shorts-redirect bullet and disclaimer were reworded so every keyword stays at 5 uses or fewer. Full text: `store/listing.md` in the distract repo |
| Why | Natural use of blocker, remove, Reels and Stories terms in the overview ([§5a](research-extensions.md#5a-distract), [§7 R3](research-extensions.md#7-all-recommendations)) |
| Version | Published with 1.3.1 |
| Change | [distract#9](https://github.com/Dev-Muhammad-Junaid/distract/pull/9) |
| Status | **prepared** 2026-12-18 · saved in dashboard – · in review – · live – |

### Smart Profiles · Chrome Web Store · Name

| | |
|---|---|
| Product | Smart Profiles Switcher (CWS id `bbaaefjcbeebkkdidmcgnfkjllclmoba`) |
| Field | Name (`public/manifest.json` `name`) |
| Old | `Smart Profiles Switcher` |
| New | `Smart Profiles: Account Switcher for Google, LinkedIn, X & Instagram` (68/75) |
| Why | Adds "Account Switcher" (top results have 86 to 2K users) and each platform name; dropping "Switcher" from the brand avoids repeating it ([§5b](research-extensions.md#5b-smart-profiles-switcher)) |
| Version | 0.3.7 → 0.3.8 |
| Change | [switchit-extension#4](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/4) |
| Status | **prepared** 2026-12-18 · uploaded – · in review – · live – |
| Watch | google account switcher, account switcher, switch google accounts, gmail account switcher, instagram account switcher (defend #1), linkedin page switcher (defend #5) |

### Smart Profiles · Chrome Web Store · Summary

| | |
|---|---|
| Field | Summary (`public/manifest.json` `description`) |
| Old | `Switch Google, LinkedIn, X, Instagram, and Facebook accounts from one overlay.` (78) |
| New | `Switch Google, LinkedIn, X, Instagram and Facebook accounts in the same tab. One shortcut, no signing out, no extra Chrome profiles.` (132/132) |
| Why | Uses the full 132 characters on search cards and the Google snippet, adds "same tab" and "signing out" ([§5b](research-extensions.md#5b-smart-profiles-switcher), [§7 R2](research-extensions.md#7-all-recommendations)) |
| Version | 0.3.8 (same upload as the name) |
| Change | [switchit-extension#4](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/4) |
| Status | **prepared** 2026-12-18 · uploaded – · in review – · live – |

### Smart Profiles · Chrome Web Store · Description

| | |
|---|---|
| Field | Description (dashboard, Store listing tab) |
| Old (opening) | "This extension improves your productivity by showing which signed-in session is currently Active and letting you open the same page as another user with one click…" |
| New (opening) | "Smart Profiles is a multi-account switcher for Gmail, Google Drive and Docs, YouTube, LinkedIn (personal profile and company Pages), X (Twitter), Instagram and Facebook Pages. It shows which signed-in account is active and opens the same page as another account with one click or Option/Alt + L, in the same tab." Then: "Landed on "You need access" in Google Drive? It tells you which of your signed-in accounts can open the file. No passwords stored, no analytics, no remote sync." |
| Rest | Built from the live text. The body says "Smart Profiles" instead of "Smart Profiles Switcher", and the shared-file and what's-new paragraphs no longer repeat "Google", so Google, LinkedIn, X and Instagram each appear 5 times or fewer. Full text: `qa/store-listing.txt` in the switchit-extension repo |
| Why | Lead with the "You need access" Google Drive problem and the account-switcher terms ([§5b](research-extensions.md#5b-smart-profiles-switcher), [§7 R3](research-extensions.md#7-all-recommendations)) |
| Version | Published with 0.3.8 |
| Change | [switchit-extension#4](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/4) |
| Status | **prepared** 2026-12-18 · saved in dashboard – · in review – · live – |

Not changed in this round: the Mac App Store (Safari) listings of both products.
