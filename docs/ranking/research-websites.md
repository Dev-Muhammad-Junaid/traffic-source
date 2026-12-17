# Being found in late 2026: classic search + AI answers, for one indie founder's sites

Research date: 2026-12-18. Web research only (nothing signed up for, submitted or posted).
Sources are 2025-2026 unless flagged. **[OFFICIAL]** = Google / Microsoft / OpenAI / Anthropic / Apple / schema owner. **[STUDY]** = vendor or practitioner data (observational, usually correlational). **[OPINION]** = expert read, no dataset. **[UNVERIFIED]** = could not confirm at source, or sources disagree.

Effort: S = under a day, M = days, L = weeks or ongoing. Impact: H / M / L, for a small site.

---

## 0. What changed in 2025-2026 (context for every recommendation)

| Fact | Source (date) |
|---|---|
| Google ran broad core updates in **March 2026** (Mar 27 to Apr 8), **May 2026** (May 21 to Jun 2) and **November 2026** (Nov 10 to 24). A **December 2026 core update was preannounced on Nov 24** but had no start date; a **December 2026 spam update began Dec 8**. There was also an August 2026 spam update. Check the status dashboard before reading any traffic change this month. | [OFFICIAL] https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history ; SER Mar: https://www.seroundtable.com/google-march-2026-core-update-complete-41145.html ; SEL May: https://searchengineland.com/google-may-2026-core-update-rollout-is-now-complete-479119 ; SER Nov: https://www.seroundtable.com/google-november-2026-core-update-done-42571.html ; Dec preannounce: https://www.seroundtable.com/google-december-2026-core-update-preannounced-42615.html ; Dec spam: https://seroundtable.com/google-december-2026-spam-update-42709.html |
| Google's own **AI optimization guide** (May 2026, I/O) says AEO/GEO "is SEO", that AI Overviews and AI Mode use the same index and ranking systems, and that **llms.txt, AI-specific markup, "chunking", rewriting for AI and manufactured mentions are myths** for Google. Structured data is not required for AI features. | [OFFICIAL] https://developers.google.com/search/docs/fundamentals/ai-optimization-guide ; https://developers.google.com/search/blog/2026/05/a-new-resource-for-optimizing ; https://developers.google.com/search/docs/appearance/ai-features |
| **Search Console now has a Generative AI performance report** (AI Overviews, AI Mode, AI in Discover). It launched Jun 3, 2026 and reached **all properties on Aug 31, 2026**. The help page lists **clicks, impressions and CTR**, by page, country, device and date. Early coverage said impressions only, so check your own property. | [OFFICIAL] https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports ; https://support.google.com/webmasters/answer/16984139 |
| **Search Console "Search generative AI" control** (in Settings) went global on Aug 31, 2026. It lets a site exclude itself from AI Overviews, AI Mode and Discover AI. Google says it is not a ranking signal elsewhere. It is not a training opt-out; that is Google-Extended. **Make sure it is set to "included"**, because Google's guide says inclusion is needed for eligibility. | [OFFICIAL] https://support.google.com/webmasters/answer/16908024 ; https://blog.google/products-and-platforms/products/search/new-controls-website-owners/ ; SEL: https://searchengineland.com/google-search-console-ai-performance-reports-and-search-generative-ai-control-rolling-out-globally-486269 |
| **Bing Webmaster Tools AI Performance** (public preview Feb 10, 2026) shows citations in Copilot, Bing AI summaries and some partners, plus "grounding queries" and per-page citations. **Intents, Topics, Citation Share and Compare** were added in June 2026. It has no click data and does not cover ChatGPT. | [OFFICIAL] https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview ; https://blogs.bing.com/search/June-2026/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare |
| Google rich results were cut again. Seven types were phased out (June 2025), Search Console/API support was removed (Jan 2026), and **FAQ rich results ended May 7, 2026**. HowTo was gone earlier. The **current gallery lists 25 features**, including Article, Breadcrumb, Event, Organization, Product, Profile page, Review snippet, **Software app**, Video and Discussion forum. | [OFFICIAL] https://developers.google.com/search/docs/appearance/structured-data/search-gallery ; https://developers.google.com/search/blog/2025/06/simplifying-search-results ; https://developers.google.com/search/blog/2025/11/update-on-our-efforts ; SEL FAQ: https://searchengineland.com/google-to-no-longer-support-faq-rich-results-476957 |
| **Self-promotional "best X" listicles** took visible losses in Jan 2026. Google did not confirm a targeted change, and Grow & Convert disputes the effect. | [STUDY] Lily Ray: https://lilyraynyc.substack.com/p/is-google-finally-cracking-down-on ; SEL: https://searchengineland.com/google-cracking-down-self-promotional-best-of-listicles-468227 ; counterpoint: https://www.growandconvert.com/seo/self-promotional-listicles/ |
| **ChatGPT search is not "just Bing."** OpenAI runs its own index (reported internal name "Labrador") alongside several external providers, including Bing/Microsoft and Google-derived results. Only about 7% of ChatGPT results overlap Google's top 10 (Ahrefs). | [STUDY] Peec, Sept 2026: https://peec.ai/blog/chatgpt-built-its-own-search-index ; Ahrefs: https://ahrefs.com/blog/is-chatgpt-really-powered-by-google/ |
| **Claude web search uses Brave Search.** Anthropic's subprocessor list names Brave, and testing showed Claude's citations matched Brave results. Brave has no robots token of its own; it follows Googlebot rules. Anthropic runs 3 bots: ClaudeBot (training), **Claude-SearchBot** (search index) and **Claude-User** (live fetch). Docs updated Feb 2026. | [OFFICIAL] https://support.claude.com/en/articles/8896518 ; SER: https://www.seroundtable.com/anthropic-updates-its-crawler-docs-40978.html ; Willison: https://simonwillison.net/b/8583 ; SEL: https://searchengineland.com/claude-visibility-brave-search-rankings-480053 |
| **Cloudflare's new-domain defaults changed Sept 15, 2026.** Training and Agent crawlers are blocked by default on pages with ads; Search crawlers are allowed. Managed robots.txt adds Content Signals (`search=yes, ai-train=no`, plus a new `use=` parameter). **If your sites are on Cloudflare, check that these toggles have not blocked the search or user-fetch bots you want.** | https://www.helpnetsecurity.com/2026/07/02/cloudflare-ai-crawler-controls/ ; [OFFICIAL] https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt |
| **GTA VI launched Nov 19, 2026** (PS5/Xbox), with record sales claimed by Take-Two. That changes what grandtheftauto67.com should publish (see section 4). | https://www.tweaktown.com/news/114806/gta-6-makes-3-79-billion-with-32-5-million-copies-sold/index.html |

---

## 1. Cross-site foundations (apply to every live site)

### 1a. Technical / indexing

| # | Do this | Why (source, date) | Effort | Impact |
|---|---|---|---|---|
| T1 | **Verify every domain in Google Search Console *and* Bing Webmaster Tools.** BWT can import from GSC. Submit an XML sitemap with accurate `lastmod` to both. | Google's AI guide lists "verify in Search Console" and indexability as the baseline (May 2026). Bing says XML sitemaps with `lastmod` help it judge freshness for AI search (Jul 2025, https://blogs.bing.com/webmaster/July-2025/Keeping-Content-Discoverable-with-Sitemaps-in-AI-Powered-Search). Bing feeds Copilot and is one of ChatGPT's sources. | S | H |
| T2 | **Turn on IndexNow** (key file plus a ping on publish or update; most hosts/CMSs have a plugin or a one-line API call). Bing, Yandex, Naver and Seznam use it. **Google does not.** | Microsoft (Feb 2026) says IndexNow helps AI systems "reference the most current version of a page". Its May 2026 post argues a stale fact is worse in grounding than in ranking (https://blogs.bing.com/search/May-2026/Evolving-role-of-the-index-From-ranking-pages-to-supporting-answers). Protocol docs: https://www.indexnow.org/documentation | S | M (H for the news site) |
| T3 | **Robots policy for AI bots: allow search and user-fetch bots; decide training separately.** Allow `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Perplexity-User`, `Bingbot`, `Googlebot`. Optionally disallow training-only bots (`GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`). That does not affect search visibility. Then check that the CDN/WAF is not overriding robots.txt. | OpenAI: blocking OAI-SearchBot removes you from ChatGPT search answers; GPTBot is independent; changes take about 24h (https://developers.openai.com/api/docs/bots, undated live doc). Anthropic: blocking Claude-SearchBot/Claude-User reduces visibility in Claude answers (Feb 2026). Cloudflare default changes (Sept 2026). For founder products, **allowing training** may also help base-model brand recall (**[OPINION]**, unproven). | S | H if anything is currently blocked; otherwise L |
| T4 | **Leave the Search Console generative-AI control on "included".** | [OFFICIAL] Aug 31, 2026 global rollout; the guide says inclusion is required for eligibility. | S | H if it is accidentally off |
| T5 | **Allow snippets.** Avoid `nosnippet` or a tiny `max-snippet`. Use `data-nosnippet` only on promo or legal blocks. | Google: pages must be "indexed and eligible to appear with a snippet" for AI features. Microsoft documents `data-nosnippet` for excluding sections (Oct 2025 guidance, https://about.ads.microsoft.com/en/blog/post/october-2025/optimizing-your-content-for-inclusion-in-ai-search-answers). | S | M |
| T6 | **Server-render the main content** (SSR/SSG). Don't hide key copy behind JS-only rendering, tabs that need a click, or waitlist modals. Use semantic HTML and real headings. | Google guide: JS SEO practices and semantic HTML, and agents read the DOM and accessibility tree (May 2026). Many AI fetchers don't execute JS (**[OPINION]**, widely reported, not officially documented per bot). | S-M | M-H for app landing pages built with heavy JS or Flutter web |
| T7 | **Core Web Vitals: pass "good" at p75 (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1)** and stop there. Treat CWV as a tie-breaker. | Long-standing thresholds (web.dev). **[UNVERIFIED]** Blog claims that the March 2026 update tightened LCP to 2.0s or raised INP's weight have no Google source. Raptive's data (May 2026 update, 4,000 sites) links resilience to *lower ad density and better page experience* (https://raptive.com/blog/googles-may-2026-core-update/). Clutter above the main content hurt in Nov 2026 (Haynes, SEJ Dec 9, 2026). | S-M | L-M |
| T8 | **Canonical hygiene:** one canonical per page; consolidate `www`/non-www and `http`; self-canonical on every indexable page; no indexable staging or preview subdomains. | Google guide: "reduce duplicate content" (May 2026). | S | M |
| T9 | **hreflang only if you actually localize.** None of these sites needs it now. AI-translated scaled content was a loser in May 2026. | Glenn Gabe, Jun 10, 2026: a site scaling AI-translated content "was hit hard" (https://www.gsqi.com/marketing-blog/core-roars-back-google-may-2026-core-update-analysis/). | n/a | n/a (avoid) |
| T10 | **Skip llms.txt, or add it as a 10-minute, zero-expectation file.** | Google: not used, "neither helps nor hurts" (May 2026). Ahrefs: 97% of llms.txt files got zero requests (2026, https://ahrefs.com/blog/llmstxt-study/). Common Crawl (Aug 2026): two-thirds are plugin-generated (https://commoncrawl.org/blog/a-content-analysis-of-llms-txt-files-from-the-july-2026-crawl-archive). Its only real use is coding agents reading docs. | S | L |

### 1b. Structured data that still pays in 2026

Use JSON-LD. It is still worth adding for **rich-result eligibility** and **entity clarity**. It is not a lever for AI citations.

| Type | Still a Google rich result? | Use on |
|---|---|---|
| `Organization` (+`logo`, `url`, `sameAs`, stable `@id`) | Yes (logo/knowledge panel signals) | Every site, on the home page |
| `WebSite` (+ `name`, `alternateName`) | Site name in results | Every site. Matters most for BankSheet, which has a crowded name. |
| `Person` / `ProfilePage` | Profile page: yes | The founder's about page on widgetsflow.com; author pages on the GTA site |
| `Article` / `NewsArticle` (+`author.url`, `datePublished`, `dateModified`) | Yes (not required for Top Stories) | GTA site, blog posts, case studies |
| `BreadcrumbList` | Yes | Any site with more than 2 levels |
| `SoftwareApplication` (`applicationCategory`, `operatingSystem`, `offers`) | Yes, but needs `aggregateRating` or `review` plus `offers` | BankSheet (once real reviews exist), and SnapDown/PixelHand **only after launch with real ratings**. Never fake ratings. |
| `Product` + `Review snippet` | Yes | BankSheet pricing page, if you mark up first-party reviews correctly |
| `VideoObject` | Yes | Demo videos (all product sites) |
| `Event` | Yes | Only for real webinars or workshops (widgetsflow) |
| `FAQPage`, `HowTo` | **No rich result** (FAQ ended May 2026). Valid schema.org, harmless. | Optional. Don't expect SERP gains. |

Evidence on schema and AI: the Ahrefs-linked study found schema markup had "no meaningful impact on AI citations" **[STUDY]**. Google says no special schema is needed for AI. Microsoft says it does use schema to help its LLMs understand pages (Oct 2025 guidance). Net: add it for rich results and Bing, not as a GEO tactic.

### 1c. Entity / authority basics (every brand)

| # | Do this | Why | Effort | Impact |
|---|---|---|---|---|
| E1 | **One consistent identity per brand:** the same name, one-line descriptor, logo, founder name and URL on the site, LinkedIn page, X/Bluesky, GitHub, Crunchbase, Product Hunt and YouTube. Link them all via `sameAs`. | Google's Organization docs say `url`/`sameAs` help identify an organization uniquely. Entity markup alone did **not** create citations in a Schema App test **[STUDY]**. Consistency is cheap hygiene, not a growth engine. | S | M |
| E2 | **Founder entity:** a real `/about` page for the founder (Person schema, photo, credentials, links), with bylines linking to it. | Google (news/Discover guidance) calls fabricated or AI-generated authors and headshots deception **[UNVERIFIED date, reported ~Oct 2026]**. Real practitioners won in Nov 2026 (Haynes). | S | M |
| E3 | **Wikidata:** create an item only if you can cite independent published sources (press, app-store listing, registry). Otherwise skip it. | Wikidata requires items to be describable with "serious and publicly available references". Unsourced brand items get deleted. Its AI benefit is asserted by entity-SEO vendors **[OPINION]**, not measured. | S | L (until there is press coverage) |
| E4 | **Brand mentions over raw links.** Aim for real third-party mentions: podcasts, guest posts with substance, YouTube reviews, Reddit/Indie Hackers threads where you genuinely help, newsletter features. | Ahrefs 75k-brand study (Dec 2025): **YouTube mentions (~0.74) and branded web mentions (~0.66-0.71)** correlate most with AI visibility; link volume correlates weakly (https://ahrefs.com/blog/ai-brand-visibility-correlations) **[STUDY, correlational]**. Google warns that *manufactured* mentions are spam (May 2026). | L | H |

---

## 2. By site type

### 2A. Services / agency: widgetsflow.com (AI training, consulting, agent setup, FlutterFlow/native apps)

**Technical**
- Separate, crawlable **service pages** for each offer (AI training for teams, AI consulting, AI agent setup, FlutterFlow development, native iOS/Android). Avoid one long homepage. Add `Organization` + `ProfilePage`/`Person` for the founder and `BreadcrumbList`. (S, H) *Why:* in the Nov 2026 update, many sites lost blog traffic but **gained on core service pages** (Haynes, SEJ Dec 9, 2026: https://searchenginejournal.com/november-core-update-hit-scaled-and-commodity-content-patterns-from-30-sites/600622).
- Put the answer first. In the first screen, say what you do, for whom, the price range or engagement model, and the proof. Don't hide this behind a lead form. (S, M-H) *Why:* "front-loaded answers" won and "buried main content" lost in Nov 2026 (same source). Kevin Indig found **44% of ChatGPT citations come from the first 30% of a page** (Growth Memo, Feb 2026 **[STUDY, paywalled]**: https://www.growth-memo.com/p/the-science-of-how-ai-picks-its-sources).

**Content**
- **Case studies with numbers and named or anonymized clients** (problem, stack, timeline, outcome, screenshots). One per project. (M, H) *Why:* Google's guide wants "unique point of view / first-hand experience / non-commodity" content (May 2026). Indig: first-party data is rarely cited but earns **3.3x** more citations when it is (Jul 2026 **[STUDY]**).
- **"Who should build X" and comparison pages written from practice**, for example "FlutterFlow vs native Swift for an MVP (what we've shipped)", "FlutterFlow vs Bubble vs custom code", "OpenAI Agents SDK vs Claude Agent SDK vs n8n for SMB agents". (M, H) *Why:* AI Mode and AI Overviews fan out into sub-queries and synthesize passages (Google AI features doc; iPullRank, https://ipullrank.com/expanding-queries-with-fanout). Comparison and "which is best" content is the format AI rewards most (Indig, Jul 2026 **[STUDY]**).
- **Avoid**: city pages ("AI consultant in {city}" × 200) and generic "what is an AI agent" posts. *Why:* scaled pages and commodity content lost in Nov 2026 (Haynes), and Google's scaled-content-abuse policy explicitly covers mass-produced pages (https://developers.google.com/search/docs/essentials/spam-policies).
- **Free tool or template as a link and citation magnet**, for example an "AI agent ROI calculator" or a downloadable "AI usage policy template for SMBs". (M, M-H) *Why:* pages with "prominent calculators or tools did well" (Nov 2026, Haynes).

**Authority**
- **Directories that still matter for agencies:** Clutch, GoodFirms, DesignRush (these review/listing sites are heavily cited for "best X agency" prompts **[OPINION]**). Also the **FlutterFlow Experts/agency directory** and partner listings for any vendor programs you qualify for (OpenAI/Anthropic partner programs, if eligible). Collect genuine Clutch reviews. (M, M-H) *Why:* AI answers for "best agency" queries tend to cite third-party lists over self-ranked lists. Lily Ray found AI Overviews cited self-promotional "best" lists but **excluded the self-promoting brand in 69% of cases** (https://lilyraynyc.substack.com/p/why-calling-yourself-the-best-could, 2026). A Semrush study reports ~81% of professional-services listicle citations went to third-party lists **[UNVERIFIED figure]**.
- **Founder-led YouTube and LinkedIn**: short build videos ("setting up a support agent in 30 min") that name the brand. (L, H) *Why:* YouTube mentions are the top AI-visibility correlate (Ahrefs, Dec 2025). YouTube is the most-cited domain in AI Overviews and AI Mode answers in several 2026 datasets (SEL: https://searchengineland.com/ai-search-engines-cite-reddit-youtube-and-linkedin-most-study-473138). Perplexity leans on LinkedIn.
- **Google Business Profile:** only if you have a **staffed address** (hybrid). A fully remote agency generally does not qualify as a service-area business, which is meant for businesses that visit or deliver to customers; service areas are limited to about 2 hours' drive and countries or states are not allowed (https://support.google.com/business/answer/9157481, https://support.google.com/business/answer/13763036). (S, L-M) **Do not create a virtual-office listing.**

**AI answers**
- Write one **canonical "What widgetsflow does / pricing / who we're for / who we're not for"** page in plain prose. AI systems quote such pages for brand prompts. (S, M) *Why:* Indig's "ghost citation" research found 62% of citations are links where the brand is never named. Clear, self-describing copy improves the odds you are *named* (Apr 2026 **[STUDY]**: https://www.growth-memo.com/p/the-ghost-citation-problem).

### 2B. B2B SaaS tool: getbanksheet.com ("BankSheet", PDF bank statement to Excel/CSV for bookkeepers; crowded name)

**Technical**
- **Brand disambiguation.** Set the `WebSite.name` "BankSheet" plus `alternateName` "BankSheet bank statement converter". Use title tags of the form "BankSheet: Bank Statement PDF to Excel/CSV Converter". Add `Organization` with a logo and `sameAs`. Use the same descriptor on G2/Capterra/Product Hunt. (S, H) *Why:* Google's site-name system and entity matching depend on consistency. With a crowded name, the descriptor is what AI systems latch onto. *(Specific tactic is my inference; I found no 2026 source on name collisions.)*
- `SoftwareApplication` + `Offer` on pricing; add `aggregateRating` only from real, on-page reviews. (S, M)
- **Per-bank landing pages** ("Convert Chase bank statement PDF to Excel") are fine **only if each one is real**: a sample statement layout, the columns it extracts, known quirks (multi-currency, running balance), and a working converter or demo on the page. (M-L, H) *Why:* programmatic pages that are just query variations are exactly what the scaled-content-abuse policy targets and what lost in Nov 2026 (Haynes; Google spam policies). Pages with genuine per-entity data and utility are the safe version.

**Content (what wins for SaaS now)**
- **The free tool on the page**: a limited free converter, sample-file preview, or "check if your bank's PDF is supported" checker. (M, H) *Why:* tools and calculators won in Nov 2026. This is also the strongest link magnet for bookkeeping blogs.
- **Honest "alternatives" and "vs" pages** (BankSheet vs DocuClipper / vs a generic PDF-to-Excel tool / vs manual entry / vs QuickBooks/Xero bank feeds), with a methodology and when *not* to choose you. (M, H) *Why:* comparison intent is what AI answers synthesize (Indig, Jul 2026). **Avoid "Best bank statement converters 2026" with yourself at #1.** Self-promotional listicles were tied to January 2026 drops (Lily Ray; disputed by Grow & Convert), and AI Overviews often cite such lists while recommending the competitors (Lily Ray, 69%). Seer (Feb 25, 2026) saw ChatGPT listicle citations fall 30% in one month; Wikipedia, Reddit and G2/Capterra gained (https://www.seerinteractive.com/insights/the-listicle-window-is-closing-in-ai-search-30-decline-mom).
- **Workflow content for bookkeepers**: "reconciling 12 months of PDFs for a catch-up client", "importing to Xero/QBO", CSV column templates. (M, M)
- **Freshness**: date and update comparison or pricing pages when facts change, not cosmetically. (S, M) *Why:* Ahrefs found AI-cited pages ~26% fresher than organic results, with ChatGPT the strongest (2025 **[STUDY, older]**: https://ahrefs.com/blog/do-ai-assistants-prefer-to-cite-fresh-content/). Google warns against changing dates without changing content.

**Authority**
- **G2 + Capterra (+ GetApp/Software Advice, same company) profiles with real reviews.** Also list on Product Hunt, AlternativeTo, SaaSHub, and Xero/QuickBooks app marketplaces if you integrate. (M, H) *Why:* G2 says its family of sites holds 84% of review-platform citations, and buyers increasingly start in AI chatbots (G2 2026 report **[STUDY, vendor-biased]**: https://learn.g2.com/g2-2026-ai-search-insight-report). However, review *count* explains little of citation variance (R² ≈ 0.009 per G2's own analysis: https://learn.g2.com/do-more-g2-reviews-mean-more-ai-visibility). **Having a profile matters more than piling up reviews.**
- **Reddit/community presence** in r/Bookkeeping, r/Accounting, the Xero/QBO communities: answer conversion questions and disclose that you're the founder. (L, M-H) *Why:* Reddit is the top or near-top cited domain in ChatGPT and Perplexity in several 2026 datasets (SEL; Semrush https://www.semrush.com/blog/most-cited-domains-ai/). Undisclosed self-promotion gets removed and could fall under "inauthentic mentions" (Google May 2026).
- **Guest posts or features on accounting-tech newsletters and podcasts** (practitioner audiences). (M, M)

### 2C. App landing pages: snapdownapp.com (Mac video downloader + media library, waitlist) and pixelhand.app (iPhone/iPad remote for Mac, not yet in App Store)

**Technical**
- **Make the page indexable and text-rich now.** Use a real H1 ("PixelHand: use your iPhone as a trackpad, keyboard and remote for your Mac"), feature sections in HTML (not baked into images), a requirements section (macOS version, iOS version, connection method), an FAQ in prose, and a privacy note. (S, H) *Why:* thin "coming soon + email box" pages have nothing for search or AI to quote. Google needs indexable, snippet-eligible text (May 2026).
- `Organization` + `WebSite` now. **Add `SoftwareApplication` only at launch**, with the App Store URL, `offers` and real ratings. The Software app rich result needs a rating or review. (S, M)
- `VideoObject` for a 30-60s demo video hosted on YouTube and embedded. (S, M-H) *Why:* YouTube is heavily cited in Google AI surfaces, and YouTube mentions are the top AI-visibility correlate (Ahrefs Dec 2025).
- **At launch:** link the App Store page both ways. Also consider an App Store pre-order: Apple supports pre-orders, which puts a live product page up before release. **[UNVERIFIED in this session]** I could not load Apple's pre-order help page; check the platform and time-window limits in App Store Connect. (S, M)

**Content**
- **One "vs / alternatives" page per real competitor set**: PixelHand vs Remote Mouse vs Mobile Mouse vs Apple's built-in Universal Control/Remote; SnapDown vs Downie vs yt-dlp GUIs vs 4K Video Downloader. Make them honest and dated. (M, H) *Why:* "alternative to X" and "X vs Y" are the dominant discovery prompts for utilities, and AI answers synthesize from such pages plus Reddit (Seer; Indig).
- **Use-case pages** (only where real): "control Keynote from iPhone", "Mac media library for downloaded lectures". (M, M)
- **SnapDown positioning risk:** "video downloader" pages attract DMCA notices, and Google demotes sites that receive many valid copyright removal notices (long-standing, pre-2025 **[OLDER]**). Frame the product around a **personal media library and lawful downloads** (your own content, Creative Commons, platforms that allow downloading), not "download any YouTube video". Don't host or link pirated content. (S, M as risk reduction)

**Authority**
- **Mac-indie channels:** Product Hunt launch, MacStories/9to5Mac/MacRumors tip lines, Setapp (if it fits), r/macapps, r/MacOS, Hacker News "Show HN" for a technical angle, plus YouTube Mac-utility reviewers. (M, H) *Why:* third-party mentions and reviews drive both links and AI mentions. "Best Mac video downloader" style prompts get answered from roundups and Reddit.
- **AlternativeTo and MacUpdate listings** at launch. (S, M)

**AI answers**
- Pre-launch, the realistic goal is **being correctly described when someone asks about the brand name**, not ranking for category prompts. Use clear self-description, a press kit page (logo, screenshots, one-paragraph description) and consistent handles. (S, M)

### 2D. News / fan site: grandtheftauto67.com (unofficial GTA VI, confirmed facts only)

**Situation change:** the game **launched Nov 19, 2026**. "Only confirmed facts" was a strong niche before launch. After launch, search demand moves to **guides, maps, collectibles, missions, cheats, performance/PS5 Pro settings, GTA Online/updates and patch notes**, where IGN, GameRant, Fandom, PowerPyx etc. dominate. The defensible angles are **speed plus verified accuracy on updates** (patches, Online events, Rockstar Newswire summaries with sources) and **niche first-hand guides** that the big sites don't cover in depth.

**Technical**
- `NewsArticle` with real `author` (linking to a Person/ProfilePage), `datePublished`/`dateModified` and images ≥ 1200px wide. Add `<meta name="robots" content="max-image-preview:large">` (needed for large Discover cards). Keep a news sitemap of the last 48h of articles. Ping IndexNow on publish. (S, H) *Why:* the Top Stories AMP requirement is gone, and Article markup is recommended but not required (Google). Discover needs large images. IndexNow gets the article into Bing/Copilot quickly.
- **Transparency pages:** About (who runs it, an "unofficial fan site, not affiliated with Rockstar/Take-Two" disclaimer), Contact, editorial policy ("what counts as confirmed", sourcing rules), corrections policy, and author bios. (S, H) *Why:* Google News and Discover content policies require company/owner and contact info, and value bylines and dates. Violations can make a site ineligible (https://support.google.com/news/publisher-center/answer/6204050 ; https://support.google.com/websearch/answer/9982767).

**Google News / Top Stories / Discover eligibility**
- **No application path.** Publishers can no longer add publications in Publisher Center, and inclusion across Google surfaces is automated (https://support.google.com/news/publisher-center/answer/9607025). Eligibility = complying with News content policies + being a site that produces timely original reporting.
- **Discover** was retuned in the **Feb 5, 2026 Discover core update** to reduce clickbait and sensationalism and to favor original content from sites with expertise (https://developers.google.com/search/blog/2026/02/discover-core-update). Headlines like "GTA 6 map leak SHOCKS fans" are now a liability. Press Gazette also reports Google replacing some publisher links in Discover with AI summaries and more YouTube and X posts **[STUDY/OPINION, 2026]**.
- **Preferred Sources**: add the Google "preferred source" button/link prompting readers to select you. Selections affect Top Stories and now AI Overviews/AI Mode for that user (expanded globally 2025-2026: https://blog.google/feed/preferred-sources-expands/). (S, M)
- **Top Stories reality check:** for "GTA 6" queries you are competing with IGN, Kotaku, Eurogamer etc. Expect Discover and long-tail Search, not Top Stories, as the main channels.

**Content**
- **Original, first-hand content wins; rewrites lose.** Haynes (Nov 2026) and Gabe (May 2026) both report commodity and rewritten content losing. A rewrite of Rockstar Newswire with no added value is the textbook loser. Add verified tables (patch notes diffs, price/stat tables, a release timeline), your own gameplay screenshots and video, and testing. (L, H)
- **Hub pages that you update** ("GTA 6 patch notes: every update", "GTA 6 Online events this week") rather than a new thin post per micro-news item. (M, H)

**Risks for an unofficial fan site**
1. **Domain trademark risk (the biggest risk).** "grandtheftauto" is Take-Two's registered mark, and the domain contains the full mark. Take-Two has won UDRP cases on domains like `grandtheftautoonline.com` (panels found confusing similarity), though it lost on `gta.tv` (GTA = Greater Toronto Area) (Hogan Lovells summary: https://www.hoganlovells.com/~/media/hogan-lovells/pdf/publication/wtrgrandtheftautomakertriumphunderudrp051113_pdf.pdf ; https://www.thedomains.com/2013/11/27/maker-of-grand-theft-auto-loses-udrp-on-gta-tv-panel-finds-it-stands-for-great-toronto-area) **[OLDER, 2013 cases]**. A monetized site on a mark-containing domain is a plausible UDRP target, and losing the domain would wipe out all SEO equity. **Mitigation:** a prominent unofficial disclaimer, no Rockstar logos or official artwork as branding, no "official"-looking design, no selling of GTA-branded goods. **Consider building the brand on a neutral name** (for example a non-trademark domain, with this one redirecting) **before** investing heavily. This is not legal advice; get a trademark lawyer's view if the site earns money.
2. **Copyright on assets.** Rockstar's policy (updated Jan 10, 2025) tolerates occasional, **non-commercial** use of in-game content by fans. Commercial use falls outside it (https://support.rockstargames.com/articles/200153756/Policy-on-posting-copyrighted-Rockstar-Games-material). An ad-monetized site uses trailer and press assets at some risk. Prefer your own screenshots, credit sources, and don't rehost leaked material.
3. **Leaks.** "Only confirmed facts" protects you here. Keep that rule post-launch for leaked DLC or Online content.
4. **Site reputation abuse does *not* apply** to a site publishing its own content. It covers third-party content exploiting a host's ranking signals (https://developers.google.com/search/docs/essentials/spam-policies). The relevant risks are scaled content abuse (auto-generated guide pages) and fake bylines.
5. **AI-generated authors or headshots** are treated as deception in Google's news/Discover guidance **[UNVERIFIED date ~Oct 2026]**. Use a real name or a real pseudonym with a real bio.

### 2E. Pre-launch: getclaimbite.com, storecleared.com

| # | Do this | Why | Effort | Impact |
|---|---|---|---|---|
| P1 | **Put up a real one-page site now, indexable** (what it is, who it's for, a founder name, a waitlist, a short FAQ), with Organization + WebSite schema, and verify in GSC + BWT. | The brand SERP and entity start forming before launch. An indexed page lets you own the brand query on day one. (Domain age itself is not a ranking factor; earned mentions are.) | S | M |
| P2 | **Claim matching handles** (X, LinkedIn, YouTube, Product Hunt "coming soon", GitHub) and link them via `sameAs`. | Entity consistency (E1). | S | M |
| P3 | **Don't publish thin placeholder pages** (empty /features, /pricing "coming soon"). Either noindex them or don't create them. | Thin or duplicate pages dilute quality signals; Google's guide says to reduce duplicates. | S | L-M |
| P4 | **Build in public with a dated changelog/blog of genuine build notes** (2-4 posts). | Creates citable, original first-hand content and gives Reddit/HN/Indie Hackers posts something to link to. | M | M |
| P5 | **Allow search bots** (T3) and **avoid Cloudflare "block AI bots" presets** if using Cloudflare. | Sept 2026 Cloudflare defaults. | S | M |

---

## 3. AI answers (GEO/AEO): evidence vs speculation

### Strong evidence (official or large studies)
1. **Classic SEO eligibility is the gate.** Google: same index and same ranking systems, no special requirements (May 2026). Glenn Gabe: drops in Google "can carry over to AI Search platforms" (Jun 2026). Vendor research says Google page-1 rank explains much more of Perplexity citation variance than domain authority **[STUDY, single vendor]**.
2. **Crawler access per engine.** ChatGPT needs `OAI-SearchBot`; Claude needs `Claude-SearchBot`/`Claude-User` plus Brave indexing (Brave follows Googlebot rules); Copilot and some ChatGPT retrieval need **Bing** indexing; Gemini, AI Overviews and AI Mode need Googlebot plus the GSC AI control set to included. [OFFICIAL]
3. **Third-party mentions correlate with AI visibility much more than links do.** YouTube mentions ~0.74, web mentions ~0.66-0.71, links weak (Ahrefs, 75k brands, Dec 2025). Correlational.
4. **Reddit, YouTube, LinkedIn, Wikipedia and G2 are the most-cited third-party domains**, with big differences by engine: YouTube dominates Google AI surfaces, Reddit is strong on ChatGPT and Perplexity, LinkedIn is strong on Perplexity (Peec 30M sources; Searchable; Tinuiti Q1 2026, via SEL https://searchengineland.com/ai-search-engines-cite-reddit-youtube-and-linkedin-most-study-473138). The mix is volatile: ChatGPT cut Reddit/Wikipedia citations in Sept 2025, then listicles fell in Jan 2026 (Semrush; Seer).
5. **Engines disagree.** Only **2.37%** of cited URLs appear across all 3 engines for the same prompt (Indig, May 2026 **[STUDY]**). Measure per engine.
6. **Freshness helps modestly**, most on ChatGPT (Ahrefs 17M citations, 2025 **[OLDER]**). Microsoft says stale facts hurt grounding (May 2026).

### Moderate evidence
- **Front-loaded, self-contained passages** get cited more: 44% of citations come from the first 30% of the text (Indig, Feb 2026 **[paywalled STUDY]**). Microsoft's Oct 2025 guidance asks for clear headings and block-level structure. Google says you **don't** need to chunk content. Reconcile it this way: write clear sections with the answer up front, and don't split pages artificially.
- **Comparison and "which is best" content with methodology** is cited most (Indig Jul 2026; Seer: growing listicles had methodology, 10-20 options and a recent date). **Self-ranked lists risk both Google demotion and AI citing you while recommending competitors** (Lily Ray 2026).
- **Original data and benchmarks** are rare but earn ~3.3x citations (Indig Jul 2026).

### Speculation / not supported
- **llms.txt** helps AI search: no evidence (Google; Ahrefs 97% unread).
- **Schema boosts AI citations**: no measurable effect found (Ahrefs-linked study). Microsoft says it uses schema for understanding.
- **Wikidata or knowledge-panel work drives AI mentions for small brands**: asserted by vendors, not shown. A Schema App test found entity work alone produced no citations.
- **Buying or seeding mentions or reviews**: Google calls manufactured mentions spam (May 2026), and Bing added AI-abuse definitions to its guidelines (https://www.searchenginejournal.com/bing-adds-geo-to-official-guidelines-expands-ai-abuse-definitions/). High risk.
- **Specific weightings** ("Perplexity weights freshness 15%") come from vendor tables with no methodology.

---

## 4. Measurement: free tools and APIs

| Tool | What it gives in late 2026 | Effort |
|---|---|---|
| **Google Search Console** | Performance (web, image, video, News, Discover); **Generative AI performance report** (AI Overviews, AI Mode, Discover AI: clicks/impressions/CTR by page, country, device, date; all properties since Aug 31, 2026); **branded vs non-branded filter** (Nov 2025, with a classification precision change around Dec 5, 2026 **[single source]**); Insights report with a branded card and experimental **social channels**; URL Inspection; Core Web Vitals. API: Search Analytics, with generative-AI data reportedly available via an optional parameter **[UNVERIFIED]**. https://support.google.com/webmasters/answer/16984139 ; https://developers.google.com/search/blog/2025/11/search-console-branded-filter ; https://developers.google.com/search/blog/2025/12/social-channels-search-console | S |
| **Bing Webmaster Tools** | Search performance; **AI Performance** (Copilot, Bing AI summaries and partner citations, grounding queries, cited pages, and since Jun 2026 intents, topics, citation share and compare; no clicks, ~3 months of history); IndexNow submission log; URL inspection; Site Scan. | S |
| **GA4** | Add a custom channel group "AI assistants" matching sources such as `chatgpt.com`, `perplexity.ai`, `copilot.microsoft.com`, `gemini.google.com`, `claude.ai`. ChatGPT appends `utm_source=chatgpt.com` without a medium, which can land in "Unassigned" (sources disagree). Expect ChatGPT referrals to be small (~0.3% of referral traffic worldwide in May 2026, SE Ranking: https://seranking.com/blog/chatgpt-referral-traffic-may-2026/). | S |
| **Server/CDN logs** (Cloudflare analytics or AI Crawl Control if used) | Confirms OAI-SearchBot, Claude-SearchBot, PerplexityBot, Bingbot and Googlebot are actually fetching pages, and that nothing returns 403s. | S |
| **PageSpeed Insights / CrUX API** | Field CWV (free). | S |
| **Manual prompt panel** | A fixed list of 15-30 prompts per brand ("best tool to convert bank statement PDF to Excel", "FlutterFlow agency", "iPhone remote for Mac"), run monthly in ChatGPT, Perplexity, Gemini, Claude, Copilot and AI Mode, logging named / cited / absent. Free. This is the only cross-engine view without paid tools. | M |
| Paid (optional) | Ahrefs Brand Radar, Semrush AI Toolkit, Peec, Profound: brand-mention tracking across engines. Not needed at this scale. | n/a |

---

## 5. Ranked top 10 for this founder (across all sites)

| Rank | Action | Sites | Effort | Impact | Key source |
|---|---|---|---|---|---|
| 1 | **Access audit in one sitting:** GSC + Bing Webmaster verified with sitemaps; GSC "Search generative AI" control = included; robots.txt and Cloudflare allow OAI-SearchBot, Claude-SearchBot/User, PerplexityBot and Bingbot; snippets allowed; main content server-rendered. | all | S | H (fixes silent exclusions) | Google May/Aug 2026; OpenAI bots doc; Anthropic Feb 2026; Cloudflare Sept 2026 |
| 2 | **Enable IndexNow** (with sitemaps and accurate `lastmod`), mandatory on the GTA site. | all | S | M-H | Bing Feb & May 2026 |
| 3 | **widgetsflow: strong service pages with the answer first, plus 3-5 numbers-driven case studies.** Retire generic blog posts. | widgetsflow | M | H | Haynes Nov 2026 (service pages up, commodity down); Google "non-commodity" guide |
| 4 | **BankSheet: put a usable free converter/checker on the site, plus a small set of genuinely distinct per-bank pages** (real samples, no templated spam). | banksheet | M-L | H | Nov 2026 tools won / scaled lost; spam policy |
| 5 | **Third-party presence where AI looks:** G2 + Capterra (BankSheet), Clutch + FlutterFlow directory (widgetsflow), Product Hunt + AlternativeTo + Mac press (apps); disclosed founder participation on Reddit. | all products | M-L | H | Ahrefs Dec 2025; G2 2026; Seer Feb 2026 |
| 6 | **One founder YouTube channel**: short demos of each product and agent builds, embedded with VideoObject. | all | L | H | Ahrefs (YouTube mentions top correlate); YouTube top-cited in AIO/AI Mode |
| 7 | **Honest "vs/alternatives" pages with methodology; no self-ranked "best X" lists.** | banksheet, snapdown, pixelhand, widgetsflow | M | H | Lily Ray Jan & 2026; Seer; Indig Jul 2026 |
| 8 | **GTA site: re-plan for after launch** (patch/Online hub pages, original screenshots, transparency pages, NewsArticle + large images + preferred-sources prompt), and **reduce trademark risk** (disclaimer; consider a neutral brand domain before investing more). | gta | M | H (risk) / M (traffic) | Discover Feb 2026; News policies; UDRP history; Rockstar policy |
| 9 | **Entity hygiene:** Organization/WebSite (BankSheet `alternateName` descriptor), founder Person/ProfilePage with real bylines, consistent `sameAs`. Wikidata only once press exists. | all | S | M | Google Organization docs; fake-byline guidance |
| 10 | **Measurement loop:** GSC Gen-AI report + branded filter, Bing AI Performance, a GA4 AI channel, monthly 20-prompt panel per brand. Read changes against the Status Dashboard (the Dec 2026 core update is preannounced). | all | S-M | M (enables everything else) | GSC Jun/Aug 2026; Bing Jun 2026 |

**Deliberately not in the top 10:** llms.txt, FAQ schema for rich results, chasing CWV beyond "good", Wikidata for brand-new products, programmatic city or variant pages, AI-translated versions.

---

## 6. Surprises and contradictions with common advice

- **Google says GEO/AEO "is SEO"** and lists llms.txt, chunking, AI-specific rewriting and manufactured mentions as myths (May 2026). Much paid GEO advice contradicts the official line.
- **FAQ rich results are gone (May 2026)**, so "add FAQ schema" checklists are outdated for Google. Bing still says it uses schema for understanding.
- **Self-ranked "best X" listicles can backfire twice**: possible Google demotion (Jan 2026, disputed), and AI Overviews citing your list while recommending competitors (69%).
- **ChatGPT is not a Bing wrapper anymore**: it has its own index plus several providers, with ~7% overlap with Google's top 10. Claude uses Brave. Ranking in Google alone doesn't cover the AI engines.
- **Review volume barely predicts AI citations** (R² ≈ 0.009 in G2's own data). Having a profile matters; review counts don't explain much.
- **Cloudflare's 2026 defaults** can quietly block AI agents and fetchers on ad-carrying pages. Check this before any content work.
- **AI referral traffic is still tiny** (ChatGPT ~0.3% of referrals). Being *named* in answers matters more than clicks, and 62% of citations are "ghost" links where the brand isn't named.
- **GTA VI is out**: "confirmed facts only" is a pre-launch positioning, and the domain itself is the site's largest legal and SEO liability.

### Items I could not verify (treat with caution)
- Whether the GSC Generative AI report API exposes AI-only clicks (reported via a Google employee's LinkedIn post, not in docs).
- The LCP 2.0s / "INP equal weight" March 2026 claims (no Google source found).
- The Semrush "80.9% of professional-services listicle citations go to third-party lists" figure.
- The date of Google's fake-byline/AI-headshot guidance (reported ~Oct 2026).
- Apple pre-order platform and time-window limits (Apple help page did not load).
- The Sept 2026 Google spam update (single source). The Aug 2026 and Dec 2026 spam updates are confirmed.
