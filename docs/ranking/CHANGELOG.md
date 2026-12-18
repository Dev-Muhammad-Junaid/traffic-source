# Listing change log

One entry per store-listing change (name, summary, description, keywords, screenshots, category) for every product and store, Chrome Web Store and App Store alike. When a rank moves in the dashboard (Growth, ASO or Store tab), look here for the most recent change that went **live** before the move.

**How to add an entry**
- Use one entry per field, newest at the top, dated the day the change was prepared.
- Record the old value exactly as the store showed it, not as a repo file had it.
- Keep **Status** current: `prepared` (text and package ready, nothing sent) → `uploaded` (package or text saved in the store console) → `in review` (submitted) → `live` (the public listing shows it). Put a date on each step: the **Live** date is the one to compare rank movements against.
- In **Why**, link the research section or the decision behind the change.

Store rules this log is held to: Chrome Web Store name ≤ 75 characters, summary ≤ 132, and no keyword more than 5 times across name, summary and description ([research-extensions.md §1c](research-extensions.md#1c-exact-listing-rules-official)).

---

## 2026-12-18 · Smart Profiles 0.3.8 rejected by the Chrome Web Store, fixed and resubmitted

The 0.3.8 submission was **rejected at 7:32 PM PKT** (14:32 UTC), Chrome Web Store reference **Yellow Argon**: "Spam and Placement in the Store: excessive keywords in the item's description". The phrase it quoted was the site list in the new opening line: "Gmail, Google Drive and Docs, YouTube, LinkedIn (personal profile and company Pages), X (Twitter), Instagram and Facebook Pages". The name and summary were not flagged. The same day the opening was rewritten without the list, saved in the dashboard, and 0.3.8 resubmitted with the same package. The 0.3.8 name and summary entries below are in review again as part of that resubmission.

Lesson for future listings: a sentence that lists sites or products counts as keyword stuffing even when each name appears only once or twice. Name the supported sites once, in one plain list, as the approved 0.3.7 listing did ([research-extensions.md §1c](research-extensions.md#1c-exact-listing-rules-official)).

### Smart Profiles · Chrome Web Store · Description (fix)

| | |
|---|---|
| Product | Smart Profiles Switcher (CWS id `bbaaefjcbeebkkdidmcgnfkjllclmoba`) |
| Field | Description, opening sentence (dashboard, Store listing tab) |
| Old (rejected) | "Smart Profiles is a multi-account switcher for Gmail, Google Drive and Docs, YouTube, LinkedIn (personal profile and company Pages), X (Twitter), Instagram and Facebook Pages. It shows which signed-in account is active…" |
| New | "Smart Profiles is a multi-account switcher for the sites where you keep more than one login. It shows which signed-in account is active…" (the rest of the description unchanged) |
| Why | Rejection "Yellow Argon" for excessive keywords in the description |
| Version | 0.3.8 (same package, resubmitted) |
| Change | [switchit-extension#5](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/5) |
| Status | rejected 2026-12-18 14:32 UTC · fixed and saved 2026-12-18 · **in review** 2026-12-18 (resubmitted) · live – (publishes automatically when approved) |

---

## 2026-12-18 · Mac App Store search update (Distract 1.3.1, Smart Profiles 0.3.8, Safari)

Why: App Store search ranks text in the name first, then the subtitle, then the keyword field, within one locale. Neither Mac listing had its main search terms ("shorts blocker", "reels blocker", "account switcher") in the name or subtitle ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each), [§1](research-app-store.md#1-ranking-factors-20252026-with-evidence)). Requested by the owner on 2026-12-18.

How each field changes: name, subtitle and keywords change only when a new version is submitted and passes review. Promotional text can change any time and is unchanged here. Both builds have the same code as the live versions. Both versions are set to **manual release**, as before: after approval they go live only when released (`asc versions release` or the Release button in App Store Connect). Use the release date as the live date.

Kept out of Safari: the new Chrome Web Store names list other companies' sites. Each Xcode project now writes its own manifest `name` and `description` into the Safari extension (a "Safari manifest" build phase), so Safari Settings still shows "Distract" and "Smart Profiles Switcher" with the current descriptions. That keeps third-party marks out of what App Review sees (guideline 2.3.7). The App Store name below is store metadata and separate from that.

### Baseline before the change (Mac App Store, US, iTunes Search API, 2026-12-18)

| Query | Distract | Smart Profiles |
|---|---|---|
| feed blocker | #32 (not in the web top 14) | – |
| shorts blocker, reels blocker | not in top 150 | – |
| account switcher | – | #32 (not in the web top 14) |
| profile switcher | – | #92 |

The API order is only a rough proxy for App Store order. Both apps had no ratings shown.

### Distract · Mac App Store · Name

| | |
|---|---|
| Product | Distract for Safari (Apple ID 6818551041) |
| Field | Name (30) |
| Old | `Distract: Feed Blocker` |
| New | `Distract: Block Shorts & Reels` (30) |
| Why | "Block Shorts" and "Reels" in the most heavily weighted field; "shorts blocker", "reels blocker" and "youtube shorts blocker" show in autocomplete ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each)) |
| Version | 1.3.0 (4) → 1.3.1 (5) |
| Change | [distract#9](https://github.com/Dev-Muhammad-Junaid/distract/pull/9) |
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (submitted 13:41 UTC) · live – (manual release) |
| Watch | shorts blocker, youtube shorts blocker, block youtube shorts, remove youtube shorts, reels blocker, feed blocker, distraction blocker, block distractions, hide youtube recommendations, social media blocker |

### Distract · Mac App Store · Subtitle

| | |
|---|---|
| Field | Subtitle (30) |
| Old | `Hide distracting page sections` |
| New | `Feed & Distraction Blocker` (26) |
| Why | Moves "feed" and "blocker" here from the old name and adds "distraction" ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each)) |
| Version | 1.3.1 (5) |
| Change | [distract#9](https://github.com/Dev-Muhammad-Junaid/distract/pull/9) |
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (submitted 13:41 UTC) · live – (manual release) |

### Distract · Mac App Store · Keywords

| | |
|---|---|
| Field | Keywords (100) |
| Old | `focus,productivity,distraction,hide,minimal,attention,detox,social,clean,declutter,calm,quiet` (live 1.3.0, read from App Store Connect) |
| New | `hide,recommendations,focus,social,media,scroll,safari,extension,detox,attention,declutter,stories` (97) |
| Why | No repeats of name or subtitle words; "productivity" is the category and already indexed. The researched list's platform names (youtube, instagram, facebook, tiktok) were left out by the owner's choice on 2026-12-18, to avoid a guideline 2.3.7 (trademark) rejection ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each)) |
| Version | 1.3.1 (5) |
| Change | [distract#9](https://github.com/Dev-Muhammad-Junaid/distract/pull/9) |
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (submitted 13:41 UTC) · live – (manual release) |

### Smart Profiles · Mac App Store · Name

| | |
|---|---|
| Product | Smart Profiles Switcher for Safari (Apple ID 6818664798) |
| Field | Name (30) |
| Old | `Smart Profiles Switcher` |
| New | `Smart Profiles: Multi Account` (29) |
| Why | "multiple accounts" shows in autocomplete; "switcher" moves to the subtitle ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each)) |
| Version | 0.3.7 (11) → 0.3.8 (12) |
| Change | [switchit-extension#4](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/4) |
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (submitted 13:41 UTC) · live – (manual release) |
| Watch | account switcher, multiple accounts, profile switcher, switch accounts, multi account, multiple gmail accounts, safari profiles, multi login, session switcher, container tabs |

### Smart Profiles · Mac App Store · Subtitle

| | |
|---|---|
| Field | Subtitle (30) |
| Old | `Every account, one shortcut` |
| New | `Account Switcher for Safari` (27) |
| Why | Exact phrase "account switcher" in the second-weighted field (the research's alternative subtitle, chosen over "Switch Logins & Sessions Fast") ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each)) |
| Version | 0.3.8 (12) |
| Change | [switchit-extension#4](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/4) |
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (submitted 13:41 UTC) · live – (manual release) |

### Smart Profiles · Mac App Store · Keywords

| | |
|---|---|
| Field | Keywords (100) |
| Old | `account,accounts,switch,multiple,login,signin,work,personal,shortcut,keyboard,workspace,overlay` (live 0.3.7, read from App Store Connect) |
| New | `multiple,cookie,container,tab,work,personal,extension,identity,sign,in,login,session,switch,shortcut` (100) |
| Why | The research list had "switcher" and "safari", which repeat the chosen subtitle, so they are left out. Gmail and google were left out by the owner's choice on 2026-12-18, to avoid a guideline 2.3.7 (trademark) rejection ([research-app-store.md §5.3](research-app-store.md#53-mac-safari-extensions-10-keywords-each)) |
| Version | 0.3.8 (12) |
| Change | [switchit-extension#4](https://github.com/Dev-Muhammad-Junaid/switchit-extension/pull/4) |
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (submitted 13:41 UTC) · live – (manual release) |

---

## 2026-12-18 · Chrome Web Store search renames (Distract 1.3.1, Smart Profiles 0.3.8)

Why: Chrome Web Store search ranks mainly on the words in the extension name. An 86-user extension holds #1 for "google account switcher" on title match alone, and both listings used bare brand names ([research-extensions.md §0](research-extensions.md#0-where-the-two-products-stand-today-observed-2026-12-18), [§1b](research-extensions.md#1b-factors-seen-in-practice-not-confirmed-by-google), [§5](research-extensions.md#5-rewrite-proposals-chrome-web-store)). Approved by the owner on 2026-12-18.

How each field changes: in the Chrome Web Store the **name** and the **summary** both come from the uploaded package (`manifest.json` `name` and `description`), so both go live only after a new version passes review. The **description** is edited on the dashboard's Store listing tab and is published with the same submission. Both items were submitted on 2026-12-18 with "publish automatically after it has passed review" on, so the live date is the day the listing changes; check the public listing title.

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
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (pending review) · live – (publishes automatically when approved) |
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
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (pending review) · live – (publishes automatically when approved) |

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
| Status | prepared 2026-12-18 · saved in dashboard 2026-12-18 · **in review** 2026-12-18 (pending review) · live – (publishes automatically when approved) |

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
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (pending review) · live – (publishes automatically when approved) |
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
| Status | prepared 2026-12-18 · uploaded 2026-12-18 · **in review** 2026-12-18 (pending review) · live – (publishes automatically when approved) |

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
| Status | prepared 2026-12-18 · saved in dashboard 2026-12-18 · in review 2026-12-18 · **rejected** 2026-12-18 (Yellow Argon); opening replaced, see the fix entry above |

The Safari builds keep their own extension names; see the Mac App Store entry above.
