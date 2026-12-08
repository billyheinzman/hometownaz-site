# Site Build & Maintenance Guide

This site is **pure static HTML** — no build step is required to deploy.
But there are a few helper scripts that keep things in sync as the site grows.

---

## The shared navigation system

Every Sun City West sub-page shows the same 17-button navigation grid
(Floor Plans, Market Intel, Community Fees, etc.). Instead of editing 18+
HTML files every time you want to add or rename a nav item, the nav lives
in **one file** and gets stamped into every page.

### Files involved

| File | Purpose |
|---|---|
| `_nav.html` | **Single source of truth** for the nav. Edit this. |
| `build-nav.py` | Reads `_nav.html` and stamps it into every page. Run this after editing. |
| `*.html` (each page) | Has `<!-- NAV:START -->` / `<!-- NAV:END -->` markers where the nav gets injected. |

### Daily workflow

**To add or rename a nav item:**

1. Open `_nav.html`
2. Add or edit the `<a href="...">` link
3. Run `python3 build-nav.py`
4. Done — every page now has the updated nav

**To check what would change without writing files:**

```bash
python3 build-nav.py --check
```

**To add the nav to a brand new page:**

Wherever you want the nav to render in the new page's HTML, paste:

```html
<!-- NAV:START -->
<!-- NAV:END -->
```

Then run `python3 build-nav.py` and the nav gets stamped in.

### Current-page highlighting

The build script automatically detects which page is which and adds a
`scw-nav-btn-current` class to the link matching the current filename.
That's what makes each page show its own nav button highlighted.

The CSS for `.scw-nav-btn-current` (white background, orange border, no
hover lift) is already included on every page.

---

## Sitemap

`sitemap.xml` is checked, and extended, with:

    python3 tools/check-sitemap.py           # report only
    python3 tools/check-sitemap.py --add     # append what is missing

It never removes an entry. A first version regenerated the file from the
pages on disk and would have deleted 380 URLs, nearly all of them
`scw-streets.html?street=...`. Those are a deliberate per-street SEO
strategy and no file-walk can see them, so regeneration is the wrong shape
for this site.

`--add` appends only the 3D floor plan pages. It holds back everything
under `homes/`, because those are individual listings, several already
sold, and whether a sold listing stays in the index is a marketing call,
not a defect. `homes/qr-sheet.html` is an internal sheet for sign QR codes
and should never be indexed. Both are still reported.

A page is listed under its own canonical URL, which keeps duplicates out
automatically: The Grand's five root-level copies canonicalise into
`sun-city-grand/`, so they are skipped.

### Two pages canonicalise to lonajking.com

`corte-bella.html` and `sun-city-west.html` carry
`rel="canonical"` pointing at `lonajking.com`. That tells search engines
the authoritative copy of those two landing pages lives on the other
domain, so whatever ranking they earn accrues there instead. Both domains
belong to the same team, so this may be deliberate; it is flagged and never
changed automatically. If it is not deliberate, point each canonical at its
own hometownaz.com URL.

---

## Photo compression

`compress-listing-photos.sh` — drop in a folder of new MLS photos, run with
an MLS number, and it picks 12, resizes to 1600px, and installs them at
`images/listings/<MLS>/01.jpg`–`12.jpg`. See the script's header comment
for usage.

---

## Cookie hunt

The Starbucks cookie-hunt feature uses 3 Vercel serverless functions in
`/api/` plus Vercel KV. See `COOKIE-HUNT-SETUP.md` for the one-time setup.

---

## Checking fee figures

Fee numbers on this site have gone stale three separate times, always the
same way: the table on the page comes from an official schedule and is
right, and the prose written beside it still quotes the previous year's
number. Nobody rereads the prose. Buyers read the prose.

Run this before publishing anything that touches fees:

    python3 tools/check-fees.py

It reports two things. First, any appearance of a fee amount that is known
to be superseded (the Corte Bella HOA at $407 when it is $710, the Sun City
assessment at $650 when it is $680). Second, forward-looking wording whose
date has passed, which is how the Sun City West page spent five months
warning about fees "CHANGING JULY 1, 2026". Deliberate history such as
"raised from $598" is recognised and left alone.

The verified figures live in the FEES table at the top of the script, each
with the schedule it came from. When a governing body publishes a new
schedule, move the old amount into that fee's retired list and put the new
one in current, in the same edit. The script is only as current as that
table.

Sources to check against:
  RCSCW (Sun City West)   suncitywest.com, membership fee schedule, renews July 1
  RCSC (Sun City)         suncityaz.org, fee sheet, renews January 1
  Corte Bella             cortebella.net, or the First American Title resale table

## Checking plan metadata

Each 3D plan file declares beds, baths and sqft at the top, then lists the
rooms traced from the drawing. The two halves can drift: the Ventana
declared 1.75 baths while its room list held a master bath, a powder room
and a second bath.

    python3 tools/check-plans.py

It reports plans whose declared bath count disagrees with the rooms traced,
and prints each plan's variantNote alongside, which often answers the
question on the spot: the Bellemont looks short a bath until you read that
only the main level is modeled and the upper level adds Bath 2.

These are candidates, not defects. Do not bulk-edit from this list. Counts
are legitimately ambiguous in three ways:

  MLS writes a shower-only bath as .75, so a plan the drawing calls "2
  baths" sells as 1.75. Gaps of .25 are ignored for that reason.

  A model may be traced with an option the base plan lacks. The Havasu is
  modeled with the guest suite and powder room option, so it really does
  have more baths than the index.

  A master suite split across two rectangles is one bathroom. Rooms whose
  ids differ only by a trailing a/b are counted once, which is how the
  Hampton's mbatha and mbathb are handled.

The plan index itself can also be checked against the sales record. For The
Grand, floor-plans.html carries the index and sg-data.js carries closed
sales with beds, baths and sqft per model. Where the drawing and the sales
both disagree with the index, the index is wrong; that comparison found
eight bad bed and bath counts. Where the index matches its drawing and only
the MLS differs, that is as-built options and the index is right.

## Checking links

    python3 tools/check-links.py

Reports internal links and assets that do not resolve on disk. It found 23
dead links the first time it ran, all from the same cause described below.

It deliberately ignores Vercel's analytics script, which exists only once
deployed, and anything inside HTML comments or script blocks. The golf page
carries nine commented-out image placeholders and the 3D template uses
{{CODE_LOWER}}; reporting those buried the real findings.

### The Grand has five pages at the site root

buyer-budget.html, community-fees.html, floor-plans.html,
monthly-closings.html and market-intel.html exist both at the root and under
sun-city-grand/. The root copies are the duplicates: their own canonical tags
point into sun-city-grand/, the sitemap lists the seventeen sun-city-grand/
pages and none of the root ones, and nothing links to them except each other.

Their navigation pointed at siblings that exist only in sun-city-grand/, so
anyone landing on /community-fees.html and clicking "Let's Golf!" got a 404.
Those links now point into the folder, which fixes the 404s without removing
any URL.

The duplication itself is still there and still costs: a correction has to be
made twice. The Grand bed and bath fixes had to be applied to both copies of
floor-plans.html on the same day. Worth deciding whether the root five should
be deleted, given nothing links to them and the sitemap ignores them, or kept
as entry points. That is a judgement about live URLs, so it is Billy's.

## Checking mobile width

    python3 -m http.server 8777 &
    node tools/check-mobile.js

Reports pages whose content is wider than a phone screen. 28 of 367 are,
none of them a 3D plan page.

Measure this the right way. The obvious test, Playwright with
`isMobile: true` comparing `scrollWidth` to `innerWidth`, reports that
everything fits. It does not. With `isMobile` the browser honours the
viewport tag and zooms out, so `innerWidth` inflates to match the content
and the overflow vanishes from the measurement while staying perfectly
visible to a person. The tool measures against the real screen width with
mobile emulation off.

Three shared components account for all 28, so each fix lands everywhere
at once:

  999px   the closings table, a DIV at 979px, on all 7 monthly-closings
          pages
  692px   TABLE.fp-table at 680px, on all 11 floor-plans pages
  572px   DIV.scw-ticker-item, on the market-intel pages

A page wider than the screen is not broken so much as zoomed out: the
floor plan finder renders at roughly 56% on a 390px phone, which is small
text for buyers who are 55 and over. These pages are otherwise responsive,
35 media queries on the floor plan page alone; these three components were
just never given small-screen rules.

How to fix is a design decision and has not been made here. The usual
options are to let the wide element scroll inside the page, to stack it,
or to drop columns below a breakpoint. Each looks different and the plan
table is the most used page on the site.

## Deploying

Drop the whole folder into your Vercel repo (or upload to your host).
There is no build step — every `.html` file is its own deliverable.

Just remember: **after editing `_nav.html`, run `python3 build-nav.py`
BEFORE deploying.** Otherwise the pages won't have the new nav.
