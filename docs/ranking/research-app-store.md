# App Store ASO for small indie apps: late-2026 research and proposals

Research date: 2026-12-18. This was read-only research: web pages, Apple docs, the iTunes Search API, apps.apple.com search pages and the public App Store autocomplete ("hints") endpoint. Nothing was signed up for, submitted or posted.

Evidence labels used throughout:
- **OFFICIAL**: Apple states it.
- **OBSERVED**: practitioner tests or vendor data.
- **DISPUTED/SPECULATIVE**: sources disagree, or the claim is unverified.

---

## 0. Snapshot: where the apps stand today (measured 2026-12-18, US unless noted)

| Query | Result |
|---|---|
| Evervalid lookup | Released **2026-12-12**, v1.0.1, **0 ratings**. Primary category Productivity, secondary Travel. Seller "Mega Creations LLC". The binary declares English only. |
| "passport expiry", iTunes Search API | Evervalid **#5** (US), **#2** (GB) |
| "passport expiry", apps.apple.com web search | Evervalid is **not in the top 12** (US). #1 ExpiryMate, #3 "Document Expiry" (24 ratings), then a crowd of new 0–1-rating clones (Expiro, Elapsa, EverPass, Expiry – Document Vault…) |
| "document expiry", "visa expiry", "id expiration", "visa reminder", "passport renewal", "expiry reminder" | Evervalid not in the top ~190 (API) |
| Pixel Hand | Not in the store yet (the lookup returns 0) |
| Mac: "feed blocker" | Distract: Feed Blocker **#32** (API). Not in the web top 14. |
| Mac: "shorts blocker", "reels blocker" | Distract not in the top 150 |
| Mac: "account switcher" / "profile switcher" | Smart Profiles Switcher **#32** / **#92** (API). Not in the web top 14. |

Notes:
- The iTunes Search API order is **not** the App Store's order. The web store and the API disagreed for Evervalid. Treat the API as a weak proxy, and the web search page (or a real device) as closer to the truth.
- The niche is being flooded by near-identical 2025–26 "Document Expiry / Expiry Reminder" apps. Almost all have 0–2 ratings, so **ratings and conversion are the main differentiators you can win on**.
- Autocomplete is a free popularity proxy. A term that appears as an autocomplete suggestion has meaningful volume.
  - Suggested (so they have volume): "document expiry", "document expiry reminder", "document expiration", "document wallet", "passport wallet", "id wallet", "visa tracker", "us passport renewal", "travel document wallet", "travel document organizer", "renewal reminder", "expiration reminder", "trackpad for mac", "remote for mac", "remote mouse mac", "mac remote", "youtube shorts blocker", "block youtube shorts", "remove youtube shorts", "reels blocker", "distraction blocker", "multiple accounts".
  - Not suggested: "passport expiry" and "passport expiration". **This suggests their popularity is low.**

---

## 1. Ranking factors (2025–2026), with evidence

| Factor | Status | Evidence |
|---|---|---|
| App name (title, 30 chars), subtitle (30), keyword field (100), primary and secondary category | **OFFICIAL** | "Search results are based on… text relevance (matches for your app's title, subtitle, keywords, and primary category)…" and "primary category and optional secondary category are indexed". Apple: don't repeat words already in the name, subtitle or category; plurals count as duplicates; use commas with no spaces. https://developer.apple.com/app-store/search/ (live page, 2026) |
| User behaviour: downloads, ratings and reviews | **OFFICIAL** (named, no weights) | Same page: "user behavior (downloads, ratings and reviews, and more)"; ratings "can influence how your app ranks". |
| Promotional text | **OFFICIAL: not indexed** | Same page: "promotional text doesn't affect your app's search ranking". |
| Description (iOS) | Not indexed (OBSERVED, consistent across vendors) | AppTweak ranking factors, 2025-07-11: https://www.apptweak.com/en/aso-blog/app-store-ranking-factors |
| Title > subtitle > keyword field weighting; words further left weigh more | OBSERVED | AppTweak (2025-07-11); Appfigures video ("words near the start of title and subtitle get more weight"; Apple has changed this at least once). No published weights. |
| Keywords combine across title, subtitle and keyword field **within one locale** but **not across locales** | OBSERVED (long-standing) | AppTweak cross-localization (2023-03-23); MobileAction; Appfigures "extend keyword list" (table updated 2023-04-25, page modified 2026). |
| In-App Purchase display names (promoted IAPs) | OBSERVED, low weight | Apple confirms promoted IAPs *appear* in search results, not that their names are indexed. Vendors (Adapty 2026, AppRadar 2026) say they are, with "low" weight. |
| Developer name | SPECULATIVE, low weight | Only older vendor posts claim it. Developer cards appear in results (OFFICIAL), so a developer-name search works, but there's no evidence it adds keyword weight. |
| In-App Event name and short description | OBSERVED | AppTweak (2025) and FoxData list event names as indexed. Apple: events appear in search, and users can search for events directly. https://developer.apple.com/app-store/in-app-events/ |
| **Screenshot caption text** | **DISPUTED** | Appfigures (Ariel, 2025-06-12) observed rank changes after the 6 June 2025 algorithm update and concluded captions are read as keywords. ConsultMyApp/APPlyzer (June 2025) tested 64 caption phrases across 8 apps and found "no strong evidence". AppTweak (2026-01-19): "no conclusive proof". Phiture (2026-03-19) says Apple disputed the OCR theory while saying screenshots matter for discoverability via AI. **Verdict:** write keyword-aligned, legible captions anyway; it's free and helps conversion. Don't rely on captions for ranking. |
| **App Store Tags** (AI + human, from your metadata) | **OFFICIAL** (US only, en-US metadata) | Tags show in search results, on Search landing pages and on product pages. You can deselect tags in App Information. "Deselecting all tags may affect your discoverability." https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-tags |
| **Custom Product Pages in organic search** (keyword-assigned) | **OFFICIAL** | Up to **70** CPPs. Assign keywords, and the CPP replaces the default page for those searches. "Each keyword combination is unique to a single product page." Rolled out July 2025 (Adapty); limit raised from 35 to 70 (Phiture 2026). Vendors say CPP keywords must come from your keyword field, not the title or subtitle (AppTweak; verify in ASC). https://developer.apple.com/app-store/custom-product-pages/ |
| Download velocity | OBSERVED (strong) | Apple names "downloads"; vendors rank velocity as the strongest behavioural input (AppTweak 2025; AppRadar 2026-04-28). |
| Search conversion (tap-through and install rate per keyword) | OBSERVED/SPECULATIVE | Widely believed (AppTweak 2025, AppRadar 2026). AppRadar cites a "March 2026 Apple research paper" for retention and conversion signals. **I could not verify that paper.** |
| Retention, engagement, crash rate | SPECULATIVE | Vendors assert it (AppTweak 2025; Phiture 2026 infers it from redownload statistics). Apple does not state it. |
| Update cadence | SPECULATIVE | Vendor advice (update every 2–4 weeks). No Apple statement. |
| Semantic, intent-based matching (beyond exact strings) | OBSERVED | Since the 5–6 June 2025 update, US results mix intents (AppTweak 2026-01-19). Stronger in English. |
| Apple Ads effect on organic rank | SPECULATIVE (indirect only) | Paid installs add download velocity. Apple does not say ads affect organic rank. |

### 2025–2026 changes timeline
- **June 2025**: the 5–6 June search algorithm update (semantic shifts; the caption-indexing debate starts). WWDC25 announces App Store Tags (US) and keyword-assigned CPPs that appear in organic search (rolled out July 2025).
- **Oct 2025**: the CPP limit is 70. Apple Ads search-term popularity history in the new API starts in Oct 2025 (MobileAction). One LinkedIn post claims the popularity formula changed then (unverified).
- **3 Nov 2025**: **apps.apple.com becomes a browsable web App Store** with search per platform (`/us/iphone/search?term=`, `/us/mac/search?term=`). It is view-only; you can't install from it. (MacRumors / 9to5Mac 2025-11-03)
- **3 Mar 2026**: Apple Ads adds **extra ad slots inside search results** (iOS/iPadOS 26.2+), up to 2 ads per query. Live in all regions by the end of March. MobileAction measured about +23% ad impressions, with the biggest gains in **Utilities, Travel and Lifestyle**, which are exactly these apps' categories. Organic results are pushed further down. https://www.mobileaction.co/report/state-of-additional-ads-in-app-store-search-results-2026/what-changed/
- **Mar 2026**: App Analytics adds 100+ metrics, peer benchmarks and cohorts (TechCrunch 2026-03-25).
- **1 Apr 2026**: 11 new metadata languages (Bangla, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Slovenian, Tamil, Telugu, Urdu), 50 in total. India's storefront mapping changed. https://developer.apple.com/news/?id=97t4mt64
- **WWDC26 (8 Jun 2026)**: creative assets (image and video) for **product page headers and search results**, the Asset Library, a product page preview tool, Personalized Collections with "App Notes" (limited rollout), and unified IAP/CPP/PPO/event submission. https://developer.apple.com/wwdc26/guides/app-store/
- **5 Oct 2026**: creative assets, the Asset Library and the preview tool go live. https://developer.apple.com/news/?id=ljpl7kyn
  - Search-results asset: 3:2, 1920×1280 to 3840×2560, image or 5–30 s muted looping video.
  - Header: 21:9, 3840×1646.
  - Specs: https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications
- **Apple Ads Platform API**: a new insights endpoint, `POST /v1/insights/apps/search-term-popularity/query`, returns top search terms by genre and country. Scores come as 1–100, 1–5 and in-genre. https://developer.apple.com/documentation/apple-ads-platform-api/query-app-search-term-popularity-data
  - Per Sonar (Aug 2026), coverage is good for head terms and weak below a popularity of about 55, so niche terms may be absent.
  - The old Campaign Management API reportedly shuts down in 2027 (ppc.land).

---

## 2. Cross-localization: which locales each storefront indexes

**Main rule (OBSERVED, widely replicated):** each storefront indexes its default locale **plus** its "additional" locales. Each locale's title, subtitle and keywords are indexed separately, and words are **not combined across locales**.

**Apple's table** lists "Additional supported language(s)" per storefront: https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations (2026). Strictly, Apple describes this as the languages that can be *displayed* there. Practitioners equate it with indexing.

| Storefront | Default locale (Apple 2026) | Additional locales (Apple 2026) | Practitioner-tested (AppTweak, 2023) | Notes |
|---|---|---|---|---|
| United States | English (US) | Arabic, Chinese (Simplified), Chinese (Traditional), French, Korean, Portuguese (Brazil), Russian, Spanish (Mexico), Vietnamese | Same 9 | **10 locales**, so up to 10× title + subtitle + keyword space |
| United Kingdom | English (U.K.) | none listed | + English (Australia) | **DISPUTED.** Test whether en-AU is still indexed in the UK. |
| Canada | English (Canada) | French (Canada) | Same | |
| Australia | English (Australia) | English (U.K.) | Same | New Zealand: same pair |
| India | **English (U.K.)** | Bangla, Gujarati, **Hindi**, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu, Urdu | Hindi primary + en-GB (pre-2026) | Changed with the April 2026 language expansion |
| United Arab Emirates | English (U.K.) | Arabic | Arabic primary + en-GB | |
| Saudi Arabia | English (U.K.) | Arabic | Arabic primary + en-GB | |
| Germany | German | English (U.K.) | Same | |
| France | French | English (U.K.) | Same | |
| Singapore | English (U.K.) | Chinese (Simplified) | zh-Hans primary + en-GB | |

### What this means
- **en-GB is the most valuable locale after en-US.** It is the default in the UK, UAE, Saudi Arabia, India, Singapore, Ireland and most of the roughly 175 smaller storefronts, and secondary in Australia, NZ, Germany, France, Mexico and others. Its keyword field should be written for "rest of world English": UK, Gulf expats, India, Singapore and Australia together.
- **US spare locales.** Evervalid already uses es-MX. Eight more are unused: fr-FR, ar-SA, zh-Hans, zh-Hant, ko, pt-BR, ru, vi. Each adds another 30 + 30 + 100 characters indexed in the US.
- **How to use spare locales:**
  1. Keep the visible title and subtitle truthful and readable. Users whose device language matches will see them.
     - pt-BR, ko, zh, ru and vi are also the *default* locales of Brazil, Korea, China, Russia and Vietnam. English text there is what those users will see.
     - Arabic is also shown in the UAE and Saudi Arabia, so English Gulf-expat keywords in ar-SA reach the US, the UAE and Saudi Arabia at once.
  2. Put **new** words in each locale's keyword field. Duplicates across locales are wasted.
  3. Put any phrase you need to rank for **as a phrase** entirely inside one locale, because words don't combine across locales.
  4. Metadata changes ship with a new version. CPPs, In-App Events and PPO can be submitted without a binary.
- **Risk (SPECULATIVE):** guideline 2.3.7 forbids irrelevant keywords, trademarks and competitor names. Filling English keywords into, say, the Korean locale is common practice and rarely rejected, but Apple has never endorsed it.

Sources:
- Apple table: https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations
- AppTweak (2023-03-23): https://www.apptweak.com/en/aso-blog/how-to-benefit-from-cross-localization-on-the-app-store
- MobileAction: https://www.mobileaction.co/blog/app-store-cross-localization/
- Appfigures: https://appfigures.com/resources/guides/extend-keyword-list

---

## 3. Conversion levers and featuring

| Lever | What to do | Source | Effort | Impact |
|---|---|---|---|---|
| First 3 screenshots (visible in search) | One benefit per screenshot, with a large, high-contrast caption that uses your target phrase ("Never miss a passport expiry", "Visa & residence permit reminders", "Private: stored on your iPhone"). Use real UI. | Appfigures 2025-06-12 (caption advice); AppTweak 2026-01-19 | M | High (conversion); ranking effect disputed |
| Search-results creative asset (new Oct 2026) | Upload a 3:2 image or 5–30 s looping video. It complements screenshots in search results. Use the preview tool. | developer.apple.com/news/?id=ljpl7kyn (2026-10-05) | M | Med. When it shows instead of or alongside screenshots isn't documented, so test it. |
| App preview video | 15–30 s and muted by default, so the first 3 s must work without sound. Especially useful for Pixel Hand, where motion explains the product. | Apple product page docs | M | Med–High for Pixel Hand |
| Ratings prompt (`SKStoreReviewController` / SwiftUI `requestReview`) | Up to **3 prompts per 365 days** (OFFICIAL). Never prompt on first launch (HIG). Prompt after a value moment and never after an error. Reply to every review. Reset the summary rating only sparingly. | https://developer.apple.com/app-store/ratings-and-reviews/ | S | **High**: competitors have 0–24 ratings, so 10–30 good ratings is a real edge |
| Product Page Optimization | Up to 3 treatments, ≤90 days, 90% confidence target. Icon tests need the icons in the binary. Low traffic means slow results, so test only big differences. | https://developer.apple.com/app-store/product-page-optimization/ | M | Med (slow at indie traffic) |
| Custom Product Pages with keywords | Up to 70. Map keyword intents (e.g. "green card", "driving licence", "visa") to a page whose screenshots match. CPP-level search impressions are shown in Analytics. | https://developer.apple.com/app-store/custom-product-pages/ | M | Med |
| In-App Events | ≤10 published, ≤31 days each, promotable 14 days ahead, name 30 / short description 50 / long description 120 characters. Must be a real time-bound moment (Major Update, Challenge, Special Event). Event cards show in search for past downloaders. Events are also nominatable for editorial. | https://developer.apple.com/app-store/in-app-events/ | S–M | Low–Med |
| App Store Tags | In App Information, keep relevant tags and deselect wrong ones (US only). | ASC Help: manage app tags | S | Low–Med |
| Featuring Nominations (ASC → Featuring) | Nominate new apps, significant updates and In-App Events **≥2 weeks ahead, ideally ~3 months**. Apple weighs UX, design, innovation, accessibility, localization and product page quality. | https://developer.apple.com/app-store/getting-featured/ | S | High if picked (rare); free to try |
| Category choice | Both categories are indexed (OFFICIAL), so don't repeat category words in keywords. Charts are a discovery surface. Travel's thresholds are plausibly lower than Productivity's (SPECULATIVE), so consider Travel as Evervalid's primary category. | Apple search page | S | Low–Med |

---

## 4. Pixel Hand pre-launch plan

1. **Get approval early, then turn on pre-order.** Free apps are eligible. The release date can be 2–180 days after the pre-order is published.
   - The pre-order page is **discoverable in search** and can be featured.
   - The app auto-downloads for everyone who pre-ordered on release day, and you can identify them via `AppTransaction.preorderDate`.
   - Whether pre-order downloads count toward launch-day velocity or charts is **not stated by Apple (unverified)**.
   - Sources: https://developer.apple.com/app-store/pre-orders/ and ASC Help "publish for pre-order". Effort S. Impact Med–High.
2. **Featuring nomination as "New app"** about 3 months before launch. Lean on native iPadOS/macOS craft, accessibility (VoiceOver, larger targets) and localization. Effort S. Impact High if picked.
3. **Landing page.** Explain the Mac helper install, show a demo GIF, and use an App Store pre-order badge plus email capture. After launch, add the Smart App Banner meta tag. The web App Store page (apps.apple.com) now renders properly in browsers and can be shared. Effort S–M. Impact Med.
4. **TestFlight public link** (up to 10,000 external testers). Shake out Wi-Fi pairing and local-network permission problems *before* public ratings exist. Collect testimonials. TestFlight feedback does not count as App Store ratings. Effort S. Impact Med (protects ratings).
5. **Mac companion listing.** If the Mac helper ships on the Mac App Store, give it its own ASO, e.g. "Pixel Hand for Mac: iPhone Trackpad Receiver". Remote Mouse does this. Two listings mean two search footprints. Effort M. Impact Med.
6. **Launch-week Apple Ads, exact match** on 5–10 long-tail terms ("trackpad for mac", "remote mouse mac", "remote for mac"). This builds early velocity and gives search-term data. Effort S. Impact Med.
7. **Launch ratings prompt**: after the 3rd successful session longer than 2 minutes. Effort S. Impact High.
8. **Communities**: r/macapps, Show HN, Product Hunt and Mac newsletters, timed to release day (not pre-order day) so installs cluster. Effort M. Impact Med.

---

## 5. Concrete metadata proposals

Character counts were checked with a script. Keyword fields have no spaces after commas, and no word repeats the title, subtitle or category within the same locale.

### 5.1 Evervalid (iPhone; categories Productivity + Travel)

**Why change:**
- "passport expiry/expiration" don't appear in autocomplete (low volume).
- "document expiry", "document expiry reminder", "document expiration", "document wallet", "passport wallet", "visa tracker" and "renewal reminder" do appear.
- "travel" and "productivity" are category words and already indexed, so drop "travel" from the keyword field.
- The UK, CA and AU titles keep "Passport Expiry", so the app holds a passport-led title in most English storefronts.

**en-US (primary)**
- Title (26/30): `Evervalid: Document Expiry`
- Subtitle (29/30): `Passport, Visa & ID Reminders`
- Keywords (98/100): `expiration,renewal,tracker,wallet,residence,permit,green,card,license,driver,expat,organizer,vault`
- Phrases this forms: document expiration, passport expiration, visa tracker, passport wallet, id wallet, document wallet, residence permit, green card expiration, driver license renewal, renewal reminder, document organizer, document vault, visa expiry, id expiry.

> **Conservative alternative:** if you'd rather keep the brand promise in the US title, use `Evervalid: Passport Expiry` / `Visa, ID & Document Reminders` (29) with the same keyword field. Validate first with Apple Ads popularity for "document expiry" vs "passport expiry".

**en-GB** (UK default; also default for the UAE, Saudi Arabia, India, Singapore and Ireland; secondary in AU, NZ, DE, FR and MX)
- Title (26): `Evervalid: Passport Expiry`
- Subtitle (30): `Visa, Residence & ID Reminders`
- Keywords (100): `document,renewal,tracker,wallet,permit,evisa,ilr,licence,driving,card,expat,emirates,iqama,organiser`
- UK eVisa is in autocomplete ("evisa uk"; BRPs were replaced by eVisas). Gulf expats search for Emirates ID and Iqama renewal.
- "brp" was rejected because autocomplete is dominated by BRP/Can-Am.

**en-CA** (Canada, with fr-CA)
- Title (26): `Evervalid: Passport Expiry`
- Subtitle (28): `PR Card, Visa & ID Reminders`
- Keywords (100): `document,expiration,renewal,tracker,wallet,permit,study,work,licence,driver,health,expat,vault,alert`

**fr-CA** (spare in Canada, currently empty): add it in **real French**, since Québec users will see it.
- Title: `Evervalid : Expiration Passeport`. 32 characters as written, so it needs shortening to ≤30, e.g. `Evervalid: Passeport, Visa`.
- Keywords in French: `expiration,renouvellement,carte,résident,permis,conduire,études,travail,rappel,portefeuille,documents`.

**es-MX** (US secondary and the Latin America default; keep it real Spanish)
- Title (28): `Evervalid: Pasaporte y Visas`
- Subtitle (28): `Recordatorio de Vencimientos`
- Keywords (96): `documentos,ine,residente,tarjeta,migratoria,permiso,licencia,renovacion,cartera,green,card,viaje`

**Add en-AU** (Australia default; NZ default; possibly UK secondary)
- Title (30): `Evervalid: Visa Expiry Tracker`
- Subtitle (29): `Passport, Licence & ID Alerts`
- Keywords (~97): `bridging,subclass,pr,medicare,document,renewal,wallet,permit,card,expat,working,holiday,whv,alert`
- "vevo" was rejected because autocomplete is dominated by Vevo/Vevor.

**Add US spare locales**

fr-FR (US secondary + France default):
- Title and subtitle: keep the same English text as en-US, or a light French version.
- Keywords (97): `ead,daca,i94,global,entry,tsa,precheck,real,naturalization,certificate,insurance,membership,nexus`. These are US documents that genuinely expire. "global entry", "real id" and "i-94" all have autocomplete volume.

ar-SA (US secondary + UAE/Saudi secondary):
- Keywords (99): `emirates,iqama,muqeem,gcc,labour,golden,residency,eid,civil,qid,kuwait,oman,bahrain,qatar,uae,saudi`
- Ideally add real Arabic title and subtitle (e.g. "تذكير انتهاء الجواز والإقامة") for Arabic-language users.

**Other actions**
- In-App Event before the summer travel season, e.g. "Summer Travel Document Check" (Special Event).
- CPPs: (a) "Green card & work permit" (keywords: green card, ead, permit), (b) "Driving licence", (c) "Visa & residence".
- If there is an IAP, give it a descriptive name (e.g. "Unlimited Documents & Family") and promote it.

**20 keywords to track (US unless marked)**

| # | Keyword | Why |
|---|---|---|
| 1 | document expiry | Autocomplete volume; core intent; weak competitors |
| 2 | document expiry reminder | Autocomplete; long-tail, high intent |
| 3 | document expiration | Autocomplete; US spelling |
| 4 | passport expiry | Current title term; currently #5 (API) |
| 5 | passport expiration | US phrasing; Mobile Passport and ExpiryMate rank |
| 6 | passport wallet | Autocomplete |
| 7 | document wallet | Autocomplete; crowded but relevant |
| 8 | id wallet | Autocomplete; dominated by state DMV wallets, tracks the ceiling |
| 9 | travel document wallet | Autocomplete (also "travel document organizer") |
| 10 | visa tracker | Autocomplete head of the visa cluster (USCIS trackers dominate) |
| 11 | visa expiry | ExpiryMate #1; direct competitor term |
| 12 | visa reminder | Autocomplete |
| 13 | expiration reminder | Autocomplete; mixed with food apps |
| 14 | renewal reminder | Autocomplete; generic renewal apps |
| 15 | id expiration | Mixed intent; ExpiryMate ranks |
| 16 | us passport renewal | Autocomplete; adjacent (State Dept online renewal) |
| 17 | residence permit | Expat core; currently parking apps rank, so it's winnable |
| 18 | green card expiration | US immigrant segment (via CPP) |
| 19 | global entry renewal | Expiring US document; autocomplete for "global entry" |
| 20 | evervalid | Brand; must be #1 |

Also track by market: GB "passport expiry", GB "evisa uk", AE "emirates id renewal", SA "iqama expiry", CA "pr card expiry", AU "visa expiry".

### 5.2 Pixel Hand (iPhone/iPad; not released)

- Title (28): `Pixel Hand: Trackpad for Mac`. "trackpad for mac" is the #1 autocomplete for "trackpad", and many rivals use the exact phrase, so it belongs in the title.
- Subtitle (28): `Remote Mouse & Screen Mirror`. This forms "remote mouse", "mac remote", "remote mouse mac", "remote for mac", "mouse for mac" and "screen mirror mac".
- Keywords en-US (97): `keyboard,touchpad,control,macbook,desktop,shortcut,deck,macro,stream,presentation,clicker,wireless`
- Keywords in a spare US locale (e.g. ko or vi, with English title and subtitle) (100): `imac,pointer,cursor,scroll,swipe,click,hotkey,launcher,buttons,volume,media,couch,laptop,air,gesture`
- en-GB: copy the en-US title and subtitle, with keywords tuned for "rest of world English" (e.g. `keyboard,touchpad,control,macbook,desktop,shortcuts,deck,macro,stream,presentation,clicker,wireless,air`).
- es-MX: real Spanish, e.g. `Pixel Hand: Trackpad para Mac` / `Mouse remoto y espejo`, with keywords such as `raton,teclado,control,remoto,pantalla,atajos,presentacion`.
- Category: Utilities (primary), so don't add "utility" as a keyword.

**20 keywords to track:** trackpad for mac, trackpad, remote mouse, remote mouse mac, mouse for mac, remote for mac, mac remote, remote control mac, remote trackpad, mac trackpad, touchpad, keyboard for mac, macbook remote, remote desktop mac, screen mirroring mac, stream deck, macro pad, presentation remote, air mouse, wireless mouse.
- Most of these are autocomplete-confirmed.
- Remote Mouse (19k ratings) dominates the head terms. Expect to win "trackpad for mac", "remote for mac", "macbook remote" and "macro pad" first, because those are crowded by 0-rating clones.

### 5.3 Mac Safari extensions (10 keywords each)

**Distract: Feed Blocker.** Proposed title `Distract: Block Shorts & Reels` (30) and subtitle `Feed & Distraction Blocker` (26). Keywords (97): `youtube,instagram,facebook,tiktok,hide,recommendations,focus,social,media,scroll,safari,extension`.
- Platform names in the keyword field are common, but guideline 2.3.7 flags trademarks, so this is a moderate risk. Don't use them in the title.
- Track: shorts blocker, youtube shorts blocker, block youtube shorts, remove youtube shorts, reels blocker, feed blocker, distraction blocker, block distractions, hide youtube recommendations, social media blocker.

**Smart Profiles Switcher.** Proposed title `Smart Profiles: Multi Account` (29) and subtitle `Switch Logins & Sessions Fast` (29). An alternative subtitle is `Account Switcher for Safari` (27). Keywords (99): `multiple,switcher,gmail,google,cookie,container,tab,work,personal,safari,extension,identity,sign,in`.
- Track: account switcher, multiple accounts, profile switcher, switch accounts, multi account, multiple gmail accounts, safari profiles, multi login, session switcher, container tabs.
- Mac search volume is small, and autocomplete reflects iOS demand.
- **Ship iPhone/iPad versions of both extensions (Safari Web Extensions run on iOS 15+, with universal purchase).** iOS demand for "shorts blocker" and "reels blocker" is far larger.

---

## 6. Free or cheap data sources

| Source | What you get | Cost | Notes |
|---|---|---|---|
| iTunes Search API `itunes.apple.com/search?entity=software|macSoftware&country=xx` | Up to 200 results, ratings, IDs | Free, official | **Order differs from the real store** (seen here) |
| apps.apple.com `/{cc}/{iphone|mac}/search?term=` | About the first 12–14 results, server-rendered, incl. ad/"buy" artifacts | Free, unofficial scrape | Closest to the real order you can get without a device; rate-limit politely |
| Autocomplete: `search.itunes.apple.com/WebObjects/MZSearchHints.woa/wa/hints?clientApplication=Software&term=` with `X-Apple-Store-Front: 143441-1,29` (US) or `143444-1,29` (GB) | Suggested queries, roughly ordered by popularity | Free, unofficial | Good yes/no popularity proxy; no numbers; iOS-centric |
| App Store Connect → App Analytics | Impressions, product page views and downloads **by source type (App Store Search, Browse, Web/App referrer)**, conversion, CPP-level and PPO results, 100+ metrics (2026) | Free | No per-keyword data |
| Analytics Reports API (ASC API) | Bulk daily reports. "App Store Discovery and Engagement" has impressions, page views and taps by source type, page type and event; "App Downloads" by source. | Free | An Admin must request the report once. Forum reports describe gaps vs the dashboard. https://developer.apple.com/help/app-store-connect-analytics/overview/analytics-reports-api/ |
| **Apple Ads account** (Advanced) | Search popularity 1–5 per keyword in the UI; keyword recommendations; with campaigns, the **Search Terms report** (real queries, impressions, taps, installs), impression share and rank; the Platform API search-term popularity rankings (1–100 by genre and country, head terms only) | Account is free; spend is up to you (e.g. $5–10/day exact match) | The only first-party per-query data; best value for indies |
| Vendors: Appfigures, AppTweak, MobileAction, Sensor Tower, Astro and others | Rank tracking, popularity, competitor metadata history | Free tiers or trials up to $$$ | Pricing not verified here |

**What an Apple Ads account adds:**
- Real popularity numbers instead of guesses.
- The real search terms that convert for you, which become the source for your keyword field.
- Defence of your brand term (rivals can bid on "evervalid").
- An early-velocity lever.
- Since March 2026, more ad slots inside search results, which push organic results down. MobileAction found the biggest gains in Utilities, Travel and Lifestyle.
- Placements: Today tab, Search tab (pre-query suggestions, low intent), Search results (top and inline), and product pages while browsing. For indies, use **Search results, exact match, on long-tail terms** only.

---

## 7. Ranked top 10

| Rank | What | Why (source, date) | Effort | Impact |
|---|---|---|---|---|
| 1 | **Ship Evervalid 1.0.2 metadata:** new en-US title, subtitle and keywords; rewrite en-GB, en-CA and es-MX | Title, subtitle and keywords are the indexed fields (Apple search page, 2026). Autocomplete shows "document expiry" has volume and "passport expiry" barely does (measured 2026-12-18). | S | High |
| 2 | **Fill Evervalid spare locales:** add en-AU and fr-CA; English extras in fr-FR and ar-SA | US indexes 10 locales; en-GB covers most of the world (Apple localization table, 2026; AppTweak 2023) | S | High |
| 3 | **Ratings prompt at the value moment** in all 4 apps (3 prompts per 365 days) | Ratings influence rank (Apple search page); competitors have 0–24 ratings | S | High |
| 4 | **Rebuild the first 3 screenshots** with keyword-aligned, legible captions, plus the Oct 2026 search-results creative asset | Conversion lever; caption indexing disputed (Appfigures 2025-06-12 vs ConsultMyApp June 2025, AppTweak 2026-01-19); creative assets (Apple, 2026-10-05) | M | High |
| 5 | **Pixel Hand: approve early, pre-order, nominate for featuring ~3 months ahead, plus landing page and public TestFlight** | Pre-orders discoverable in search, free apps allowed, up to 180 days; nominate 2 weeks to 3 months ahead (Apple pre-orders and getting-featured pages) | M | High |
| 6 | **Pixel Hand title "Trackpad for Mac"** with the subtitle and keywords above | #1 autocomplete for "trackpad"; the incumbents are 0-rating clones (measured 2026-12-18) | S | High |
| 7 | **Port both Safari extensions to iPhone/iPad** (universal purchase) and rename the Mac listings as proposed | Mac ranks are #32 to unranked today; iOS demand for shorts/reels blockers is far larger | L | High |
| 8 | **Open an Apple Ads account**; check popularity; run a $5–10/day exact-match test on 10 terms per app; defend brand terms | Only first-party popularity and search-term data; extra ad slots since March 2026 (MobileAction) | S–M | Med–High |
| 9 | **Evervalid CPPs with assigned keywords** (green card/EAD, driving licence, visa/residence) | CPPs replace the default page in organic search for assigned keywords; limit 70 (Apple CPP page; July 2025 rollout) | M | Med |
| 10 | **Weekly rank-tracking job** using web search pages, the iTunes API and autocomplete across US/GB/CA/AU/AE, plus the ASC Analytics Reports API "App Store Search" source | Measures whether changes 1–9 work; free data sources (section 6) | S | Med |

Honourable mentions:
- Tidy App Store Tags (US). S / Low–Med.
- In-App Event for the travel season. S / Low–Med.
- Consider Travel as Evervalid's primary category. S / Low–Med (speculative).
- Descriptive promoted IAP names. S / Low.

---

### Disputed or speculative claims, in one place
- Screenshot caption OCR indexing (Appfigures yes; ConsultMyApp, AppTweak and Phiture say unproven or disputed by Apple).
- Retention, crash rate or update cadence as direct ranking signals (vendor claims only).
- An Apple "March 2026 research paper" on ranking signals (cited by AppRadar, not found).
- UK indexing en-AU (AppTweak 2023 test vs Apple's 2026 table listing none).
- Apple's table is "supported languages"; equating it with indexing is a practitioner inference.
- Developer name or IAP names as ranking inputs (weak or unclear).
- Whether pre-order downloads count toward launch velocity or charts (Apple silent).
- The Apple Ads popularity formula change in Oct 2025 (single LinkedIn source).
- Filling spare locales with off-language keywords: common practice, but guideline 2.3.7 risk is non-zero.
