# How small browser extensions get found (December 2026): Distract and Smart Profiles Switcher

Research date: 2026-12-18. This was read-only research: web searches, official docs, and live store pages. I fetched them with plain HTTP and did not sign in.

**Evidence labels used below**
- **[Official]**: Google, Microsoft, Mozilla or Apple documentation or blog.
- **[Observed]**: my own scrape of live Chrome Web Store (CWS) search and listing pages on 2026-12-18 (`chromewebstore.google.com/search/<query>?hl=en`, first page of results, logged out, US English).
- **[Practitioner]**: third-party blogs. Most of them sell tools or services, and none publishes controlled data.

---

## 0. Where the two products stand today (observed 2026-12-18)

| | Distract | Smart Profiles Switcher |
|---|---|---|
| CWS title | `Distract` (8 chars) | `Smart Profiles Switcher` (23 chars) |
| CWS summary | "Click the parts of YouTube, X, Facebook and Instagram you don't want, and they're gone." (87/132) | "Switch Google, LinkedIn, X, Instagram, and Facebook accounts from one overlay." (78/132) |
| Users / rating | 31 users, 5.0 (2 ratings) | 29 users, 5.0 (1 rating) |
| Media | 4 screenshots + video | 5 screenshots + video |
| Languages | English only | English (US) only |
| Last updated | Nov 12, 2026 (v1.3.0) | Oct 10, 2026 (v0.3.7) |
| Category | Workflow & Planning | Tools |
| Mac App Store | "Distract: Feed Blocker", subtitle "Hide distracting page sections", no ratings shown | "Smart Profiles Switcher", subtitle "Every account, one shortcut", no ratings shown |

**Where they rank in CWS search right now [Observed]**

| Query | Distract | Smart Profiles Switcher |
|---|---|---|
| distract | **#3** (behind an unrelated study timer also called "Distract", 8 users, and "Distract Less Chess") | n/a |
| hide youtube shorts / block reels / hide reels / feed blocker / hide feed / news feed blocker / facebook feed blocker / hide distractions / distraction blocker youtube / hide youtube comments / hide x trending / social media blocker / instagram reels blocker | not in top 10 | n/a |
| instagram account switcher | n/a | **#1** |
| linkedin page switcher | n/a | **#5** |
| smart profiles switcher | n/a | #1 |
| account switcher / google account switcher / profile switcher / multiple accounts / switch linkedin accounts / switch google accounts | n/a | not in top 10 |

Both titles are a bare brand name, and the summaries use less than 70% of the 132 characters. Distract does not even win its own brand search.

**Competitor snapshot [Observed]**

| Extension | Title (chars) | Users | Rating (count) | Shots | Langs |
|---|---|---|---|---|---|
| Unhook - Remove YouTube Recommended & Shorts | 44 | 1M | 4.9 (4.7K) | 5 | 1 |
| Remove YouTube Shorts | 21 | 300K | 4.4 (747) | 5 | 1 |
| News Feed Eradicator | 20 | 200K | 4.5 (2.4K) | 5 | 1 |
| UnDistracted - Hide Facebook, YouTube Feeds | 43 | 70K | 4.8 (636) | 5+video | 1 |
| SocialFocus — Hide Feeds, Block Shorts & Remove Distractions | 60 | 40K | 4.3 (217) | 4 | **64** |
| Antigram - Explore & Reels Blocker | 34 | 40K | 4.7 (306) | 3 | 1 |
| Hide - Social Media Distraction Blocker | 39 | 8K | 4.6 (122) | 5+video | **50** |
| FocusTube: Block YouTube Shorts, Hide Recommendations & Distractions | 68 | 8K | 4.6 (150) | 4 | 6 |
| Block & Hide Feeds for X/Twitter, Instagram, YouTube - Distraktless | 67 | 997 | 4.8 (6) | 3 | 1 |
| SessionBox One - Multi-Login Anti-Detect Tool | 45 | 10K | 3.0 (37) | 5 | 2 |
| SessionHub: Multi-Account Browsing in Isolated Tabs | 51 | 4K | 3.6 (26) | 1 | 1 |
| multiAccounts - multi accounts for any sites | 44 | 3K | 2.7 (6) | 4 | 26 |
| CookieSwapper - Multi Account Switcher | 38 | 2K | 4.4 (21) | 0+video | 15 |
| Google Account Easy Switch | 26 | 931 | 4.9 (9) | 2 | 1 |
| Google Accounts Autopilot | 25 | 843 | 4.8 (15) | 3 | 1 |
| SessionBox - Multi-Login, No App Needed | 39 | 757 | 4.6 (11) | 5 | 6 |
| Switch between Multiple Google Accounts (last updated 2022) | 39 | 138 | 3.7 (6) | 1 | 1 |
| Google Account Switcher: Same Tab | 33 | **86** | 5.0 (3) | 1+video | 1 |

HideFeed has no CWS listing under that name; a search for "hidefeed" returns other items.

**What these rankings show [Observed]**
- An exact title match beats user count. "Google Account Switcher: Same Tab" has **86 users** and ranks **#1 for "google account switcher"** and #2 for "account switcher", ahead of 931- and 843-user rivals. "Switch between Multiple Google Accounts" was last updated in 2022 and has 138 users and a 3.7 rating, yet ranks #3 for "switch google accounts" and #6 for "google account switcher". Every one of them has the query words in its title.
- In "hide youtube shorts", Unhook (1M users, 4.9) ranks only **#9**. Eight smaller items whose titles contain "YouTube Shorts" or "Hide Shorts" rank above it.
- The pattern fits Extension Ranker's analysis of more than 120,000 ranking data points (Feb 24, 2026): title match decides the bracket, and users and ratings reorder results inside it. https://extensionranker.com/chrome-web-store-seo/how-chrome-web-store-ranking-works
- Search result cards show title, publisher, rating and the **summary**. The listing's HTML `<title>` is "<Name> - Chrome Web Store", and its meta description is the summary. Both fields therefore also serve as your Google search result snippet.

---

## 1. Chrome Web Store ranking and discovery

### 1a. What Google says officially
| Factor | Source |
|---|---|
| "Search results are ranked by several criteria, including metadata from the listing page… a heuristic that takes into account ratings from users as well as usage statistics" (downloads vs uninstalls over time). Design, a clear purpose, onboarding and ease of use are also named. New items can take hours to be indexed. | [Official] https://developer.chrome.com/docs/webstore/discovery (fetched 2026-12-18) |
| "Search ranking and recommendations are ordered based on the item name, description relevancy, popularity, and user experience." The number of ratings and the average rating are used for prioritisation. | [Official] https://support.google.com/chrome_webstore/answer/12225786 |
| Badges "do not boost organic search ranking"; you cannot pay for them. | [Official] discovery page |
| **Refreshed rating (Aug 20, 2026):** the displayed rating now leans on **more recent reviews**. | [Official] https://developer.chrome.com/blog/cws-review-updates-2026 |
| **Featured badge discontinued (Aug 20, 2026):** self-nominations closed that day and pending nominations were closed. The discovery page now says **Editors' Choice** replaces the deprecated Featured badge. It is "purely editorial", and you **cannot nominate** your own item. | [Official] blog above and discovery page |
| **Established Publisher:** granted automatically for verified identity plus a few months of clean policy compliance (covers about 75% of items). Verified organisation publishers with it also get a publisher page with a selectable "spotlight item". | [Official] discovery page |
| Home page, marquee and collections are picked by editors for performance, design, usefulness and broad appeal. "Solicitations to be placed in a collection are not accepted." | [Official] discovery page |
| "Recommended for you" style surfaces exist (the dashboard counts impressions from recommendation sections), and Google's 2023 redesign coverage says they are tailored to past installs. No developer controls are documented. | [Official] https://developer.chrome.com/blog/cws-analytics-revamp; [Practitioner] TechRadar 2023 |
| **Publication limits (Aug 2026):** each publisher now has a default of **2 extension slots**, never lower than the number already published. Increases are requested in the dashboard. | [Official] review-updates blog |

### 1b. Factors seen in practice (not confirmed by Google)
| Factor | Likely weight | Evidence |
|---|---|---|
| **Title contains the query words**, ideally as an exact phrase | Very high | [Observed] above; [Practitioner] Extension Ranker 2026; SHOTA, dev.to, 17 extensions, weekly impressions +340% after renames (no control group): https://dev.to/ktg0215/chrome-web-store-seo-how-i-optimized-17-extensions-for-search-2maj |
| Summary and description match | Medium | [Official] "description relevancy"; AMO (Firefox) code weights summary 3.0 and description 2.0 against name up to 100, and CWS likely behaves similarly |
| Users and weekly users, installs minus uninstalls | Medium, reorders within the title-match bracket | [Official] usage statistics; [Observed] Unhook, News Feed Eradicator |
| Rating average and count, recency | Medium (also click-through) | [Official]; refreshed rating Aug 2026 |
| Uninstall rate and early churn | Medium | [Official] "downloads vs uninstalls over time"; [Practitioner] extensionfast.com (Jun 2026, speculative) |
| Update frequency | Low or unproven | [Practitioner] only. The observed counterexample is a 2022 listing still ranking |
| Permissions | Indirect: install conversion and review speed | [Official] best practices: follow permission-warning guidelines "to improve install rates" |
| Localization | Opens new search surfaces in other UI languages | [Official] per-locale descriptions and screenshots; [Observed] SocialFocus (64 languages), Hide (50), Aurora (51); [Practitioner] SHOTA reports Japanese drove 40% of installs for one extension |
| Screenshots, promo tiles, video | Conversion, not rank. The small tile shows on home, category and search surfaces | [Official] best-listing page |

### 1c. Exact listing rules [Official]
- **Name:** manifest `name` allows at most **75 characters** (https://developer.chrome.com/docs/extensions/reference/manifest/name). The store shows the manifest name, so changing it means uploading a new package and passing review. The URL slug follows the name, but the old ID-based URL keeps working.
- **Summary:** **132 characters or fewer**, plain text, shown on the home page, category pages and search results. Avoid superlatives, generic praise and references to competitors (https://developer.chrome.com/docs/webstore/best-listing).
- **Title guidance:** "Clear and descriptive… without keyword stuffing."
- **Description:** an overview paragraph followed by a short feature list. **Keyword spam** is "irrelevant or excessive keywords… to manipulate ranking". Examples given: lists of sites, brands or keywords without substantial added value, lists of regional locations, and **repeating the same keyword more than 5 times**. **Unattributed or anonymous testimonials are not allowed.** A blank description or a missing icon or screenshot means rejection. https://developer.chrome.com/docs/webstore/program-policies/listing-requirements
- **Images:** 128px icon; 1 to **5 screenshots** at 1280x800 or 640x400, full bleed; small promo tile 440x280; marquee 1400x560 (used only if you are featured); optional YouTube video. Screenshots and video can be localized, tiles cannot. Don't put store-status claims such as "Editor's Choice" or "#1" in images. https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- **Featured badge:** discontinued as of Aug 20, 2026, and there is no longer any way to request it. Editors' Choice cannot be requested. The only official levers are quality, the refreshed rating, and a verified website plus Established Publisher status.

---

## 2. Other stores

### Microsoft Edge Add-ons
- **Search terms field [Official]:** up to 7 terms, each at most 30 characters, 21 words in total. They are hidden from users and can be localized. Description must be 250 to 10,000 characters. Up to 6 screenshots (640x480 or 1280x800), plus the same 440x280 and 1400x560 tiles. Certification takes up to 7 business days. https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension (updated 2026-11-23)
- **Porting effort [Official]:** the Chrome APIs and manifest are "code-compatible". You need to remove `update_url` and change any "Chrome" wording in the name or description. https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/port-chrome-extension (2026-08-12). **Effort S (half a day).**
- **Worth it?** Yes for both, as a cheap extra surface. The keyword field is a real advantage, and competition is thinner. Edge users can already install from CWS, so expect modest gains. **Impact low-med.**

### Firefox AMO
- **How search works [Official, addons-server docs, ©2024]:** Elasticsearch scoring. **Name** gets an exact-match boost of 100, phrase 8, all-terms 6 and prefix 3. **Summary** scores 3 and **description** 2. The score is multiplied by log2(average daily users). "Recommended" and "By Firefox" items get a ×5 weight. https://mozilla.github.io/addons-server/topics/development/search.html. In short, name match beats everything, as on CWS.
- **[Observed via AMO API, 2026-12-18]:** for "hide youtube shorts", a 35-user add-on named exactly "Hide YouTube Shorts" ranks #2, above a 62K-user one. The niche has demand: "Hide Youtube-Shorts" has 108K daily users and News Feed Eradicator 9K. Account switchers on Firefox are tiny (37 users at most), because Firefox's own **Multi-Account Containers** (424K) dominates.
- **Listing:** summary limited to 250 characters; up to 2 categories; tags. https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/
- **Recommended program:** curated for performance, safety, UX and broad relevance. You **can self-nominate** by emailing amo-featured@mozilla.org (the page dates from 2019 but is still live). Being Recommended also gives the ×5 search weight. https://extensionworkshop.com/documentation/publish/recommended-extensions/
- **Porting effort:** **M (1 to 3 days).** Firefox MV3 needs `background.scripts` (or an event page) rather than only `service_worker`, plus `browser_specific_settings.gecko.id`. **New Firefox extensions since Nov 3, 2025 must declare `data_collection_permissions`** ("none" for both products). https://blog.mozilla.org/addons/2025/10/23/data-collection-consent-changes-for-new-firefox-extensions/ Smart Profiles also depends on each site's multi-login URL behaviour, which needs retesting under Gecko.
- **Worth it?** **Distract: yes.** The audience fits (privacy and anti-feed users), a name match ranks easily, and you can self-nominate for Recommended. **Smart Profiles: low priority**, because Containers covers the use case.

### Opera add-ons
- Opera and other Chromium browsers (Brave, Vivaldi, Arc) can install from CWS directly. Forum reports from 2025 to 2026 describe addons.opera.com reviews taking weeks to months with no response (https://forums.opera.com, many threads). **Skip** for both products. **Impact low.**

---

## 3. Safari and the Mac App Store

- **How people find Safari extensions [Official]:** the Safari menu has a **Safari Extensions** item that opens the App Store's Extensions category ("the safest and easiest way to discover and install extensions"). The category has editorial spotlights and top charts. Users also search the Mac App Store for terms like "Safari extension". https://support.apple.com/guide/safari/sfri32508/mac; https://developer.apple.com/safari/extensions/
- **New in macOS 27 and iPadOS 27 (fall 2026) [Official]:** with Apple Intelligence on, the Smart Search field's **Page menu has "Describe Extension"**. The user types something like "hide Shorts on YouTube", and **"Safari checks the App Store to see if a matching extension already exists"** before offering to generate one. This is a new natural-language discovery surface, so your App Store name, subtitle, keywords and description should read like the requests people type. Generated extensions can't load remote content or third-party services (MacTech, Dec 7, 2026), so a real App Store extension still wins on richer features. https://www.mactech.com/2026/12/07/how-to-use-safaris-customization-extension-feature-in-macos-27/
- **App Store search ranking [Official]:** "text relevance (matches for your app's title, subtitle, keywords, and primary category), as well as user behavior (downloads, ratings and reviews…)". Name and subtitle are 30 characters each. The **keyword field is 100 characters**, comma-separated with no spaces; don't repeat words from the name, subtitle or category. Promotional text does not affect ranking. https://developer.apple.com/app-store/search/ Guideline 2.3.7 warns against packing keywords with **trademarked terms or other app names**. Platform names that describe compatibility (youtube, instagram) are common practice but carry some review risk, so keep them factual.
- **Editorial [Official]:** use **Featuring Nominations** in App Store Connect at least 2 weeks ahead, or up to 3 months for wider consideration, tied to a launch or meaningful update. Editors weigh UX, design, uniqueness, accessibility, localization and the product page. https://developer.apple.com/app-store/getting-featured/ The Extensions category page itself seems to be curated, and one developer forum thread reports an app that never appeared there (https://developer.apple.com/forums/thread/116830).
- **Ratings:** neither Mac app has enough ratings to show a summary. Use `SKStoreReviewController` (`requestReview`) in the container app after the extension has been enabled.

**Proposed Mac metadata**

| | Distract | Smart Profiles Switcher |
|---|---|---|
| Name (30) | `Distract: Feed Blocker` (keep) | `Smart Profiles Switcher` (keep) |
| Subtitle (30) | `Hide Shorts, Reels & Feeds` (26) | `Account switcher for Google` (27) |
| Keywords (100) | `youtube,instagram,facebook,twitter,focus,distraction,remove,block,comments,trending,nosurf,adhd` (95) | `gmail,linkedin,instagram,twitter,facebook,multiple,login,session,pages,docs,drive,keyboard,shortcut` (99) |

---

## 4. Off-store channels

| Channel | What works | Evidence | Fit |
|---|---|---|---|
| **Google search for "<problem> extension"** | The CWS listing is your search result: its title is "<Name> - Chrome Web Store" and its snippet is the summary. A keyworded title therefore helps Google rankings too. A how-to page or video on widgetsflow.com ("How to hide YouTube Shorts on desktop", "How to switch LinkedIn Page vs personal profile") can rank for informational queries. Searching "switch between multiple google accounts linkedin pages extension same tab" already surfaces Smart Profiles Switcher's CWS page. | [Observed] page HTML and web search results 2026-12-18 | Both, high |
| **AI answers (ChatGPT, Perplexity, Google AI Overviews, Claude)** | They draw on store listings, listicles, Reddit threads and AlternativeTo. Anecdotal reports describe install spikes after chatbot mentions. Paid placement doesn't exist, so the work is to appear in the pages they cite. | [Practitioner] https://dev.to/extensionbooster/chatgpt-is-quietly-recommending-chrome-extensions-heres-how-to-get-yours-on-the-list-283h (anecdotal) | Both, medium |
| **AlternativeTo** | Pages exist for Unhook, SocialFocus, News Feed Eradicator, DF YouTube and FocusTube. Add Distract as an alternative to each, and Smart Profiles as an alternative to SessionBox. These pages rank in Google and are cited by AI answers. | [Observed] https://alternativeto.net/software/unhook/ , /socialfocus , /news-feed-eradicator | Distract high, Smart Profiles medium |
| **Reddit** | Answer existing "how do I hide Shorts or Reels on desktop" threads in r/nosurf, r/digitalminimalism, r/productivity, r/ADHD and r/chrome. For Smart Profiles, use r/LinkedInTips, r/socialmedia and r/gsuite. Help first and disclose that you made it; self-promo rules vary by subreddit. Growth is slower but stickier than Product Hunt. | [Practitioner] nexasphere.io 2026, extensionfast.com 7-day plan (estimates 20 to 40 installs per good post) | Both, medium-high |
| **YouTube** | Search demand is for short tutorials ("how to remove Shorts from YouTube on PC"). A 60 to 90 second video can also be the listing video and be cut into Shorts or Reels. | [Practitioner] Web Highlights reportedly reached 100K users mainly through search plus YouTube (nexasphere) | Distract high |
| **Product Hunt** | A one-day spike of perhaps 50 to 200 installs. Best used once, after the listing rewrite, with the store video ready. | [Practitioner] extensionfast.com, nexasphere.io | Low-med |
| **Newsletters and listicles** | Pitch "best YouTube distraction blockers 2026" style roundups and digital-wellbeing or productivity newsletters. For Smart Profiles, pitch social-media-manager and LinkedIn-creator newsletters (people who post as both a personal profile and a Page). | Practitioner consensus | Medium |

What drives installs, in order: (1) appearing for the exact phrase people type, in the store and on Google; (2) social proof (rating count above about 10, and users); (3) one clear first screenshot showing the before and after; (4) third-party mentions such as Reddit, AlternativeTo and listicles, which also feed AI answers.

---

## 5. Rewrite proposals (Chrome Web Store)

### 5a. Distract

**Title (manifest `name`, at most 75):**
- **Recommended:** `Distract: Hide YouTube Shorts, Reels & Feeds on X, Facebook, Instagram` (70 chars). It contains the exact phrase "Hide YouTube Shorts" (the largest query family, with 300K and 1M-user incumbents), "Reels", "Feeds" and all four platform names. The brand stays first, so the brand query is fixed too.
- Alternative: `Distract – Hide Shorts, Reels & Feeds on YouTube, X, Facebook, Instagram` (72).
- Use "Hide" rather than "Block" or "Remove" in the title and work the other verbs into the summary and description, because the product hides sections rather than blocking sites.

**Summary (at most 132):**
`Hide YouTube Shorts, Instagram & Facebook Reels, X trends and feeds. Click any part of the page to hide it; click again to undo.` (128)

**First lines of description:**
> Distract is a feed blocker and Shorts blocker for YouTube, X (Twitter), Facebook and Instagram. Remove YouTube Shorts, recommendations and comments, block Instagram and Facebook Reels and Stories, and hide X Trending and Who to follow without blocking the whole site.
>
> Open the popup and you see the page as a map of blocks. Click a block and that section disappears; click it again and it's back. No account, no analytics, no network requests.

(Then keep the current per-site lists. Keep each keyword at 5 uses or fewer, and keep the trademark disclaimer.)

**Target search terms (ranked by likely value)**

| # | Term | Why |
|---|---|---|
| 1 | hide youtube shorts | Largest family; title would contain the exact phrase |
| 2 | youtube shorts blocker / block youtube shorts | Same intent; many incumbents but most have weak ratings |
| 3 | remove youtube shorts | 300K-user exact-title incumbent; win this through the description and Google |
| 4 | hide reels / block reels | Covered by "Reels" in the title; mid-sized competitors (583 to 40K users) |
| 5 | instagram reels blocker | Antigram has 40K users; strong intent |
| 6 | feed blocker / news feed blocker | News Feed Eradicator (200K) ranks #1; long-tail positions 2 to 10 are weak (0-rated items) |
| 7 | hide feed / social media feed blocker | Top 10 includes items with 3.6 or lower ratings |
| 8 | facebook reels blocker / hide facebook reels | Incumbents rated 3.1 to 3.5 |
| 9 | distraction blocker youtube / youtube distraction free | Unhook and FocusTube; very competitive |
| 10 | hide youtube comments | Feature match; mid competition |
| 11 | hide x trending / hide twitter trends | Small field (Disable Twitter/X Trends, 4.1) |
| 12 | hide youtube recommendations | Unhook territory, long tail |
| 13 | instagram explore blocker / hide instagram stories | Long tail |
| 14 | nosurf / digital wellbeing extension | Off-store (Reddit, Google) more than CWS |
| 15 | distract (brand) | Currently #3; fixed by the keyworded title plus more installs |

### 5b. Smart Profiles Switcher

**Title (at most 75):**
- **Recommended:** `Smart Profiles: Account Switcher for Google, LinkedIn, X & Instagram` (68). It contains "Account Switcher", where the top results have 86 to 2K users and are beatable, plus each platform name. The current #1 for "instagram account switcher" should hold.
- More aggressive: `Google Account Switcher for LinkedIn, X, Instagram – Smart Profiles` (67). It has the exact phrase "Google Account Switcher", the biggest query in this niche, at the front. It is slightly less natural to read, so A/B it later if the first title stalls.
- Dropping "Switcher" from the brand string avoids "Switcher… Switcher" stuffing.

**Summary (at most 132):**
`Switch Google, LinkedIn, X, Instagram and Facebook accounts in the same tab. One shortcut, no signing out, no extra Chrome profiles.` (132)

**First lines of description** (stop repeating the summary as line 1):
> Smart Profiles is a multi-account switcher for Gmail, Google Drive and Docs, YouTube, LinkedIn (personal profile and company Pages), X (Twitter), Instagram and Facebook Pages. It shows which signed-in account is active and opens the same page as another account with one click or Option/Alt + L, in the same tab.
>
> Landed on "You need access" in Google Drive? It tells you which of your signed-in accounts can open the file. No passwords stored, no analytics, no remote sync.

**Target search terms (ranked)**

| # | Term | Why |
|---|---|---|
| 1 | google account switcher | Biggest niche query; top results have 86 to 931 users |
| 2 | account switcher | Mixed results (Twitch, GitHub, Reddit switchers); a multi-site title can win |
| 3 | switch google accounts / switch between multiple google accounts | Weak incumbents (138 users, last updated 2022) |
| 4 | gmail account switcher | Incumbent has 36 users |
| 5 | multiple accounts / multi account | Session-container tools (SessionBox 10K, multiAccounts 3K); different mechanism, so say "no separate containers" |
| 6 | linkedin page switcher / switch linkedin page and profile | Currently #5; few real competitors; high-intent social-media-manager audience |
| 7 | instagram account switcher | Currently #1; defend it |
| 8 | switch linkedin accounts | Top 10 contains no actual switcher |
| 9 | google drive "you need access" wrong account | Google and Reddit problem query; good for a how-to page |
| 10 | x / twitter account switcher | Small field |
| 11 | facebook page switcher | Small field |
| 12 | profile switcher | Results are mostly cookie or user-agent tools; moderate |
| 13 | multi login / sessionbox alternative | AlternativeTo and Google |
| 14 | youtube account switcher | Long tail |
| 15 | smart profiles (brand) | Already #1 |

---

## 6. Measurement

- **CWS Developer Dashboard [Official]** (https://developer.chrome.com/docs/webstore/metrics, https://developer.chrome.com/blog/cws-analytics-revamp):
  - Daily **installs** and **uninstalls**, broken down by country, language and OS.
  - **Impressions**: listing page views, broken down by `utm_source`, `utm_medium` and `utm_campaign`, plus impressions in browse, recommendation and featured surfaces.
  - **Weekly users**: daily counts over 30 days, by region, language, OS and version. These count installations, not activity.
  - An **enabled vs disabled** ring chart, month-over-month trends, and CSV export.
  - There is no per-query search-rank data. Track rank yourself; the CWS search HTML can be scraped as done here.
- **Google Analytics 4 for the listing [Official]** (https://developer.chrome.com/docs/webstore/google-analytics): opt in on the Store listing tab. You get `page_view`, `session_start`, `first_visit`, `user_engagement` and a custom **`install`** event (counted when the user accepts the permission prompt), with session and first-user source, medium and campaign. Mark `install` as a key event. Limits: data retention is **2 months**, the Marketer role is fixed, there is no Ads linking, and data is thresholded at low volume. **Tag every off-store link with UTM parameters** (reddit, alternativeto, youtube, producthunt, site) to measure the view-to-install rate per channel.
- **API [Official]:** Chrome Web Store API **v2** (launched Oct 15, 2025; v1 was turned off Oct 15, 2026) covers upload, `fetchStatus`, publish, staged publish and deploy percentage. It has **no stats endpoints**, so metrics come from dashboard CSV and GA4. https://developer.chrome.com/blog/cws-api-v2
- **Other stores:** Edge Partner Center analytics; AMO statistics (daily users, downloads, by source with UTM); App Store Connect Analytics (impressions, product page views, conversion, search vs browse sources).
- **Weekly KPI set:** listing page views → installs (conversion %), 7-day uninstalls per installs, weekly users, rating count, and rank for the top 5 terms per product.

---

## 7. All recommendations

| # | What to do | Why (source, date) | Effort | Impact |
|---|---|---|---|---|
| R1 | Keyworded CWS titles (section 5) | [Official] item name is ranking input (support.google.com, current); [Observed] exact-title items with 86 to 138 users rank #1 to #3 (2026-12-18); Extension Ranker Feb 2026 | S (manifest change plus review) | **High** |
| R2 | Fill the 132-character summaries with secondary terms | [Official] summary shown on search, home and category pages and used as the Google snippet (best-listing; observed HTML) | S | High |
| R3 | Rewrite description openings with natural keywords (each used 5 times or fewer); Smart Profiles stops repeating its summary | [Official] listing requirements, keyword-spam rule | S | Med |
| R4 | Ask for ratings in the product after a success moment (Distract after the 3rd hide; Smart Profiles after the 5th switch), with a permanent "not now". No incentives. Aim for 10+ ratings | [Official] ratings count and average affect order; refreshed rating weights recent reviews (Aug 20, 2026) | S-M | High |
| R5 | Fix onboarding and retention: a first-run page showing one click to hide Shorts, or the shortcut and a demo switch | [Official] "downloads vs uninstalls over time", onboarding named as a factor (discovery page) | M | High |
| R6 | Localize the listing (summary, description, screenshots) into es, pt-BR, de, fr, ja, id, hi, then ship `_locales` | [Official] per-locale listing fields; [Observed] SocialFocus 64 languages and Hide 50; [Practitioner] dev.to 2025-26 | M | Med-High |
| R7 | Fill all 5 screenshots, with frame 1 a before-and-after showing the outcome; add a 440x280 tile; use a 60 to 90 second video | [Official] best-listing ("preferably the maximum allowed five"); conversion | S-M | Med |
| R8 | Add Distract to AlternativeTo (as an alternative to Unhook, SocialFocus, News Feed Eradicator, DF YouTube) and Smart Profiles (to SessionBox); answer Reddit threads with UTM links | [Observed] those pages exist; [Practitioner] AI answers and Google cite them | S | Med-High |
| R9 | Mac App Store: new subtitles and keywords (section 3); in-app review prompt; Featuring Nomination with the next update | [Official] Apple search page and getting-featured page; macOS 27 Describe Extension checks the App Store | S | Med |
| R10 | Write two or three how-to pages on widgetsflow.com plus YouTube tutorials aimed at problem queries | [Observed] the CWS page and site already appear for problem queries | M | Med |
| R11 | Port Distract to Firefox AMO (`data_collection_permissions: none`), use an exact-match name, and self-nominate for Recommended | [Official] AMO name boost up to 100 and Recommended ×5; data-consent rule Nov 3, 2025 | M | Med |
| R12 | Publish both on Edge Add-ons with 7 search terms each | [Official] Edge search terms field, docs 2026-11-23 | S | Low-Med |
| R13 | Opt in to GA4 for both listings; UTM-tag every external link; weekly KPI sheet and rank tracking | [Official] GA4 store-listing docs; dashboard UTM breakdown | S | Med (enables everything else) |
| R14 | Verify widgetsflow.com as the official URL so it shows under the title; keep privacy fields exact | [Official] dashboard listing docs | S | Low |
| R15 | Request a higher publication limit before launching a 3rd extension | [Official] default 2 slots (Aug 20, 2026) | S | Low (risk avoidance) |
| R16 | One Product Hunt launch after R1 to R7 are live | [Practitioner] one-day spike of 50 to 200 installs | M | Low-Med |
| — | Don't: stuff brand lists, use anonymous testimonials, claim "#1" or "Editor's Choice" in images, buy reviews, or chase the Featured badge (it no longer exists) | [Official] listing requirements, best-listing, Aug 2026 blog | — | — |

---

## 8. Top 10, ranked

1. **Rename both CWS titles to keyword-bearing names** (R1). S effort, high impact. This is the single biggest lever: rank is gated by title match, and the field shows that 86-user items can hold #1.
2. **Use the full 132-character summaries** (R2). S, high. They feed both CWS search cards and Google snippets.
3. **Prompt for ratings in the product and aim for 10+ recent reviews each** (R4). S-M, high. Since Aug 2026 the displayed rating weighs recent reviews, and rating count shows on every search card.
4. **Improve first-run onboarding to cut uninstalls** (R5). M, high. Google names downloads vs uninstalls and onboarding as ranking inputs.
5. **Turn on GA4, UTM-tag all links and track rank weekly** (R13). S, medium. Without it you can't tell which of these steps worked.
6. **List on AlternativeTo and answer Reddit threads** (R8). S, med-high. These pages are cited by Google and AI answers.
7. **Localize both listings into 6 or more languages** (R6). M, med-high. Every language is a new, less contested search surface.
8. **Mac App Store metadata refresh and featuring nomination** (R9). S, medium. The new macOS 27 "Describe Extension" flow checks the App Store first.
9. **Complete 5 screenshots and a promo tile with a before-and-after first frame** (R7). S-M, medium. These raise conversion from search impressions.
10. **Port Distract to Firefox, with an exact-match name and a Recommended self-nomination** (R11), and **publish both on Edge with search terms** (R12). M plus S, medium. Smart Profiles on Firefox is low priority because Containers dominates there.

### Caveats
- The CWS rank snapshots come from one logged-out US-English session on one day. Personalization and locale change results.
- Practitioner sources are mostly vendors without controlled data, so their weights and percentages are indicative only.
- The Google "Editors' Choice" wording comes from the current discovery page. I found no separate announcement post.
- Mac App Store screenshot counts could not be read from the public page.
