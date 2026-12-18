# Ranking playbook: every product, every place it can be found

Written 18 Dec 2026 from three research passes (full reports, with sources and dates, next to this file):
[websites](research-websites.md) · [browser extensions](research-extensions.md) · [App Store](research-app-store.md).

Every listing change (names, summaries, descriptions, keywords) is logged with its date and status in [CHANGELOG.md](CHANGELOG.md), so a rank move can be traced to the change that caused it.

How to read it: each product lists **what's already done** in the dashboard, **what you need to do** (store listings, accounts and site code the dashboard can't change), and **what to watch** in the dashboard afterwards. Effort is S / M / L; the order inside each list is the order to do things in.

---

## What matters most, across everything

1. **Search engines match words in names and titles first.** On the Chrome Web Store an 86-user extension holds #1 for "google account switcher" because the phrase is in its title, while a 1M-user one sits at #9 for "hide youtube shorts". The App Store works the same way: title, then subtitle, then the hidden keyword field. Both your extensions and Evervalid have titles that waste this.
2. **Ratings are the next lever** and you have almost none: Evervalid 0, Distract 2, Smart Profiles 1. Every niche here is full of new 0–2-rating apps, so 10–20 real ratings is enough to stand out. Ask in the product at the moment it has just been useful (iOS allows 3 prompts a year).
3. **AI answers are "just SEO" plus third-party presence.** Google's own May 2026 guide says so and calls llms.txt and AI-specific rewriting myths. What correlates with being named by ChatGPT, Perplexity, Gemini and Claude is mentions on YouTube, Reddit, review sites and directories, and pages that answer plainly. Claude's web search uses Brave, ChatGPT its own index plus others, so ranking in Google alone doesn't cover them.
4. **Don't buy shortcuts that now backfire:** self-ranked "best X" lists (Google drops in Jan 2026; AI Overviews cite them but name the competitors 69% of the time), templated city/bank/variant pages (scaled-content abuse, hit in the Nov 2026 core update), FAQ schema for rich results (ended May 2026), keyword stuffing in store listings (Chrome: more than 5 repeats is spam).
5. **Two Google updates are moving rankings right now:** the December 2026 spam update (8–9 Dec) and the January 2027 core update (rolling out since 16 Dec). The Checkup page dates their reviews; don't change site structure until they settle.

---

## Done in the dashboard (no action needed)

- **Checkup page** (nav → Checkup): Google update follow-ups with a decision log, problems across products, setup gaps, weekly/monthly routine.
- **ASO tab** on Evervalid, Pixel Hand app, and the Mac (Safari) versions of Distract and Smart Profiles: daily App Store ranks in 10 countries, deeper ranks from the browser, the title/subtitle/keyword field read from App Store Connect, keyword ideas, a live lookup with App Store autocomplete.
- **Researched keywords loaded** into the ASO tab: 20 for Evervalid, 20 for Pixel Hand, 10 each for the two Mac extensions. First ranks arrive after the 17:30 UTC run.
- **Growth tab per product:** 3 buyer prompts each (asked to Claude and Gemini weekly), competitors, listings found online, Domain Rating (first reading in the next daily run).
- **Robots check:** no site blocks an AI search bot in robots.txt.

---

## Evervalid (iPhone)

**You, in App Store Connect (next version, 1.0.2):**
1. **New US title and subtitle (S, high).** Autocomplete shows "document expiry", "document wallet", "passport wallet" and "visa tracker" get searched; "passport expiry" barely does.
   - Title `Evervalid: Document Expiry` (26) · Subtitle `Passport, Visa & ID Reminders` (29)
   - Keyword field (98): `expiration,renewal,tracker,wallet,residence,permit,green,card,license,driver,expat,organizer,vault`
   - Safer variant if you want "passport" in the US title: `Evervalid: Passport Expiry` / `Visa, ID & Document Reminders`.
   - Your current field wastes space on `document` (fine) but also `travel` (a category word, already indexed) and `pr`/`scan`/`date` (weak).
2. **Rewrite the other locales; each is indexed separately and words don't combine across them (S, high).**
   - en-GB is the default in the UK, UAE, Saudi Arabia, India and Singapore: title `Evervalid: Passport Expiry`, subtitle `Visa, Residence & ID Reminders`, keywords `document,renewal,tracker,wallet,permit,evisa,ilr,licence,driving,card,expat,emirates,iqama,organiser`.
   - en-CA: subtitle `PR Card, Visa & ID Reminders`; es-MX in real Spanish: `Evervalid: Pasaporte y Visas` / `Recordatorio de Vencimientos`.
   - Add **en-AU** (`Evervalid: Visa Expiry Tracker`) and **fr-CA** (real French).
   - Use two spare US locales for extra keywords: **fr-FR** `ead,daca,i94,global,entry,tsa,precheck,real,naturalization,certificate,insurance,membership,nexus` and **ar-SA** `emirates,iqama,muqeem,gcc,labour,golden,residency,eid,civil,qid,kuwait,oman,bahrain,qatar,uae,saudi`. Small risk under guideline 2.3.7; common practice.
   - Full locale table and reasoning: [research-app-store.md §2 and §5.1](research-app-store.md).
3. **Ratings prompt** after a document is saved and its reminder set (S, high).
4. **First three screenshots** with legible, keyword-matching captions ("Never miss a passport expiry", "Visa & residence permit reminders", "Private: stays on your iPhone") (M, high).
5. **Custom Product Pages with assigned keywords** (green card/EAD, driving licence, visa/residence): since July 2025 they can replace your default page in organic search for those terms (M, medium).
6. **In-App Event** before the summer travel season ("Travel document check") (S, low-medium).
7. **Developer website:** the App Store listing has none. Add widgetsflow.com (or an Evervalid page) as the marketing/support URL: a free link and an AI-answer signal (S).

**Watch:** ASO tab ranks for "document expiry", "passport wallet", "visa tracker"; Growth → AI answers for its 3 prompts.

---

## Pixel Hand (iPhone/iPad app, not released) and pixelhand.app

**You, before launch:**
1. **Metadata (S, high):** title `Pixel Hand: Trackpad for Mac` ("trackpad for mac" is the #1 autocomplete for "trackpad"; rivals are 0-rating clones), subtitle `Remote Mouse & Screen Mirror`, keywords `keyboard,touchpad,control,macbook,desktop,shortcut,deck,macro,stream,presentation,clicker,wireless`.
2. **Get the build approved early and open a pre-order** (free apps qualify, up to 180 days; pre-orders are searchable). **Nominate for featuring** in App Store Connect 2 weeks to 3 months before launch. Public TestFlight link on the site (M, high).
3. **pixelhand.app (S–M, high):** a real H1 and feature text in HTML (not images), requirements (macOS/iOS versions), a demo video on YouTube embedded on the page, Organization + WebSite markup now, SoftwareApplication only at launch with real ratings. **Add a sitemap**; the dashboard's check found none and no structured data. Remove or fix the "Source code" link (the DeckHand repo is private).
4. **Honest comparison page:** Pixel Hand vs Remote Mouse vs Mobile Mouse vs Universal Control (M, high).
5. **At launch:** Product Hunt, r/macapps, Mac sites' tip lines, AlternativeTo, MacUpdate.

**Watch:** ASO tab (the 20 keywords show "not found" until it's live, then rank from day one).

---

## Distract (Chrome extension + Mac Safari)

**You, in the Chrome Web Store dashboard (S, high; the single biggest lever):**
1. **Title** (75 max): `Distract: Hide YouTube Shorts, Reels & Feeds on X, Facebook, Instagram` (70).
2. **Summary** (132 max): `Hide YouTube Shorts, Instagram & Facebook Reels, X trends and feeds. Click any part of the page to hide it; click again to undo.` (128)
3. **First lines of the description:** see [research-extensions.md §5a](research-extensions.md). Keep each keyword to 5 uses or fewer.
4. **Ratings prompt** inside the extension after a week of use; better first-run onboarding (uninstalls are a ranking input) (S–M, high).
5. **Microsoft Edge Add-ons** (about half a day; has a hidden 7-term search field) and **Firefox** (worth it for Distract: name matches dominate, and you can self-nominate for Recommended) (M, medium).
6. **Mac App Store:** title `Distract: Block Shorts & Reels`, subtitle `Feed & Distraction Blocker`. macOS 27's Safari "Describe Extension" checks the App Store for matches, so the subtitle matters more now. Nominate for featuring.
7. **Ship it for iPhone/iPad** (Safari Web Extensions run on iOS 15+, one purchase): iOS demand for "shorts blocker"/"reels blocker" is far larger than Mac (L, high).
8. **Off-store:** AlternativeTo, helpful Reddit answers (disclose you made it), a YouTube demo.

**Watch:** ASO tab (Mac ranks for the 10 keywords); Store tab for installs/uninstalls after the rename.

---

## Smart Profiles Switcher (Chrome extension + Mac Safari)

**You, in the Chrome Web Store dashboard (S, high):**
1. **Title:** `Smart Profiles: Account Switcher for Google, LinkedIn, X & Instagram` (68). Alternative to test later: `Google Account Switcher for LinkedIn, X, Instagram – Smart Profiles`.
2. **Summary:** `Switch Google, LinkedIn, X, Instagram and Facebook accounts in the same tab. One shortcut, no signing out, no extra Chrome profiles.` (132)
3. **Description:** stop repeating the summary as line 1; lead with the "You need access" Google Drive angle ([research-extensions.md §5b](research-extensions.md)).
4. Already #1 for "instagram account switcher" and #5 for "linkedin page switcher": defend those, go after "google account switcher" (top results have 86–931 users).
5. **Edge:** yes. **Firefox:** low priority (Multi-Account Containers owns that niche).
6. **Mac App Store:** title `Smart Profiles: Multi Account`, subtitle `Switch Logins & Sessions Fast` or `Account Switcher for Safari`.
7. A how-to page on widgetsflow.com for the Google Drive "You need access, wrong account" problem: a real search query with weak results.

**Watch:** ASO tab (Mac); Store tab installs.

---

## Widgetsflow (widgetsflow.com, services)

**You, on the site (in order):**
1. **Meta description and WebSite markup:** the dashboard flags both missing (S).
2. **One page per service** (AI training, AI consulting, agent setup, FlutterFlow, native apps), answer first: what, for whom, price range or engagement model, proof. Nov 2026 rewarded service pages and front-loaded answers (S–M, high).
3. **3–5 case studies with real numbers** (problem, stack, timeline, outcome) (M, high).
4. **Comparison pages from practice:** "FlutterFlow vs native Swift for an MVP", "OpenAI Agents SDK vs Claude Agent SDK vs n8n for small businesses" (M, high).
5. **Founder page** with Person/ProfilePage markup and bylines that link to it; the same name, descriptor and links everywhere (S, medium).
6. **Directories where AI looks for agencies:** Clutch, GoodFirms, the FlutterFlow Experts directory (already on your Growth → Links to-do list). Ask past clients for Clutch reviews (M, high).
7. **Founder YouTube demos** ("setting up a support agent in 30 minutes"): YouTube mentions are the strongest correlate of AI visibility (L, high).
8. **Skip:** city pages, generic "what is an AI agent" posts, a self-ranked "best AI agencies" list.

**Watch:** Growth → Search (non-branded clicks), AI answers for the 3 prompts, Checkup for the January core update review.

---

## BankSheet (getbanksheet.com, SaaS)

1. **Name clash:** title `BankSheet: Bank Statement PDF to Excel/CSV Converter` (the current title is 80 characters, Google cuts at ~60), WebSite `alternateName` "BankSheet bank statement converter", the same descriptor on G2/Capterra/Product Hunt (S, high). Decide whether the dashboard should call it BankSheet.
2. **A free converter or "is my bank supported?" checker** on the site: tools won in Nov 2026 and attract links (M, high).
3. **Per-bank pages only where each is real** (sample layout, columns, quirks, a working demo); never templated (M–L, high).
4. **Honest "vs" pages:** vs DocuClipper, vs manual entry, vs QuickBooks/Xero bank feeds; say when not to pick you (M, high).
5. **G2 and Capterra profiles** (having one matters more than review count), Xero/QuickBooks app stores if you integrate, r/Bookkeeping help with disclosure (M, high).

---

## SnapDown (snapdownapp.com, Mac app)

1. Text-rich, indexable landing page now (features, requirements, FAQ in prose, privacy note), Organization + WebSite markup, a demo video (S, high).
2. **Position it as a personal media library and lawful downloads** (your own content, Creative Commons, platforms that allow it). "Download any YouTube video" pages draw DMCA notices, which Google demotes for (S, risk).
3. Comparison page: SnapDown vs Downie vs 4K Video Downloader vs yt-dlp GUIs (M, high).
4. Launch channels: Product Hunt (note: another "SnapDown" exists there), r/macapps, Show HN, Setapp if it fits, MacUpdate, AlternativeTo.

---

## GTA 67 (grandtheftauto67.com)

1. **GTA VI launched on 19 Nov 2026.** "Confirmed facts only" was a pre-launch angle; demand has moved to patch notes, Online events, guides. Build **updated hub pages** ("every GTA 6 patch", "this week in GTA Online") with your own screenshots, not rewrites of Rockstar posts (M–L, high).
2. **Transparency pages** (About with an "unofficial, not affiliated with Rockstar/Take-Two" disclaimer, contact, editorial and corrections policy, real author bios) are required for Google News/Discover (S, high).
3. NewsArticle markup with real authors, large images and `max-image-preview:large`, a news sitemap, **IndexNow** on publish, Google's "preferred source" link (S, high).
4. **Biggest risk: the domain contains Take-Two's trademark**, and they have won domain disputes over similar names. Before investing more, consider moving to a neutral brand domain with this one redirecting. Not legal advice; ask a trademark lawyer if it earns money.

---

## Claimbite and StoreCleared (not live)

Nothing to rank yet. When they go live: a text-rich page, Search Console + Bing + sitemap on day one, the tracking snippet, then the same checklist as SnapDown. The Checkup page will drop their "home page answered 530" items once the sites resolve.

---

## Every site: the one-sitting access check (S, high)

- [ ] **Cloudflare → Security → Bots / AI Crawl Control:** make sure it doesn't block OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot or Bingbot. robots.txt is fine on every site, but Cloudflare's Sept 2026 defaults can block at the edge, which the dashboard can't see.
- [ ] **Search Console → Settings:** the generative-AI (AI Overviews / AI Mode) control left on "included".
- [ ] **IndexNow** on every site (Bing, Copilot and ChatGPT's Bing source see changes in hours; Google ignores it). Most important for GTA 67.
- [ ] Every site verified in Search Console and Bing with a sitemap (Pixel Hand, Claimbite, StoreCleared still need sitemaps).

---

## Apple Ads (when you open an account)

Worth it mainly for data: real search popularity per keyword, the actual search terms that convert (the best source for the keyword field), and defending "evervalid" against rivals bidding on it. Start with $5–10 a day, exact match, 10 long-tail terms per app, Search results placement only. The ASO tab has a placeholder ready for its API key.

---

## What the dashboard could add next

- **Chrome Web Store listing check** on the Growth tab: title has a keyword, summary uses its 132 characters, rating count and recency, compared with the top competitors for your terms.
- **App Store Connect Analytics Reports** in the ASO tab: impressions, product page views and downloads from App Store search vs browse, so each listing change shows its effect.
- **Weekly autocomplete check** of tracked App Store keywords (does each one still show as a suggestion?) as a free popularity signal.
- **IndexNow ping** from the dashboard when a site's sitemap changes.
