# Northern Ireland dealer stock: who lets us use their listings? (9 Dec 2026)

**Short answer:** none of the 24 NI dealers checked gives permission to reuse their listings, and
none publishes an open stock feed or API. Every lawful route runs through the dealer's consent,
delivered by the software that already sends their stock to Auto Trader and UsedCarsNI.

**How this was checked:** each dealer's website terms, privacy/legal pages, `robots.txt` and footer
were read. No vehicle listings were collected. Where a site's bot protection blocked access, we
stopped (marked "couldn't read"). Quotes marked _(snippet)_ come from search-engine summaries of a
page that was blocked, so confirm them in a normal browser before relying on them.

## Dealers

**Verdicts:**

- **Prohibits:** the terms forbid reuse.
- **Silent:** there are no website terms, or the terms don't mention reuse. Copyright in photos and
  descriptions, and UK database right, still apply, so silence is not permission.
- **Couldn't read:** blocked by bot protection.

| Dealer                                | Town                                | Verdict                      | Notes                                                                                                                                 | Website provider              |
| ------------------------------------- | ----------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Charles Hurst Group (incl. Usedirect) | Belfast + NI                        | Prohibits _(snippet)_        | "personal and non-commercial use only"; "framing, spidering or similar means, is expressly prohibited". Site 403 (Akamai)             | Sitecore (inferred)           |
| Agnew Group (Sytner's NI arm)         | Belfast + NI                        | Prohibits _(snippet)_        | "personal use only"; commercial use needs "prior written permission". Site 403 (Cloudflare)                                           | unknown                       |
| Desmond Motors (Ford)                 | Derry~Londonderry                   | Prohibits                    | "You must not: Republish material… Reproduce, duplicate, or copy… Redistribute content". robots.txt: `ai-train=no, use=reference`     | own (Nuxt)                    |
| MB Motors Ballymena                   | Ballymena                           | Prohibits, licence available | "You must not use any part of the content on our site for commercial purposes without obtaining a licence"; invites requests by email | Starkwood / DealerKit         |
| Donnelly Group                        | Dungannon + NI                      | Silent                       | No website terms of use. robots.txt disallows `*/vehicle-search/*`, `*/search/*`, `*/api/*`                                           | GForces NetDirector (Keyloop) |
| Roadside Motor Group / Edwin May      | Lurgan, Armagh, Lisburn, Coleraine… | Silent                       | Terms are finance/FCA only                                                                                                            | Drupal (own)                  |
| Eakin Bros                            | Maydown, Londonderry                | Silent                       | No terms. robots.txt blocks `CarsnipBot` (an aggregator) by name                                                                      | Autoweb Design                |
| J C Motors                            | Carrickfergus                       | Silent                       | No terms. robots.txt disallows `/showroom/` (stock)                                                                                   | AutoVici                      |
| The Car Company                       | Belfast                             | Silent                       | Privacy policy only                                                                                                                   | Car Dealer 5                  |
| Stream Motors                         | Lisburn                             | Silent                       | Privacy policy only                                                                                                                   | Car Dealer 5                  |
| BM Autoexchange                       | Newtownards                         | Silent                       | Privacy policy only                                                                                                                   | Car Dealer 5                  |
| European Prestige NI                  | Newtownabbey                        | Silent                       | Sale contract only                                                                                                                    | racecar                       |
| Turbo Cars                            | Newry                               | Silent                       | No terms page                                                                                                                         | WordPress (Drive Digital)     |
| Paul Blaney Motors                    | Belfast                             | Silent                       | No terms; robots.txt disallows `/showroom/`                                                                                           | AutoVici                      |
| Brian McManus Car Sales               | Dungiven                            | Silent                       | No terms; robots.txt disallows `/showroom/`                                                                                           | AutoVici                      |
| Pat O'Kane Car Sales                  | Derry~Londonderry                   | Silent                       | No terms                                                                                                                              | UsedCarsNI dealer websites    |
| John Mulholland Motors                | —                                   | Couldn't read                | Bot check page                                                                                                                        | unknown                       |
| J M C Automobiles                     | Newry                               | Couldn't read                | Cloudflare challenge                                                                                                                  | unknown                       |
| Magee Automotive                      | Lisburn                             | Couldn't read                | Cloudflare 403                                                                                                                        | Click Dealer                  |
| Cobra Cars NI                         | Lurgan                              | Couldn't read                | Cloudflare 403                                                                                                                        | Click Dealer                  |
| Lava Auto                             | Lisburn                             | Couldn't read                | Cloudflare 403                                                                                                                        | Click Dealer                  |
| Prestige Motors NI                    | Antrim                              | Couldn't read                | Cloudflare 403                                                                                                                        | Click Dealer                  |
| Auto Q                                | Belfast                             | Couldn't read                | Cloudflare 403                                                                                                                        | Click Dealer                  |
| Clive Hamilton Motors                 | Cookstown                           | Couldn't read                | Cloudflare 403                                                                                                                        | Click Dealer                  |

**Totals:** 4 prohibit, 12 silent, 8 couldn't be read, 0 allow.

All six Click Dealer sites share one robots.txt template. It disallows `/api/`, `/search/` and
`/terms.php`, and blocks CCBot and others.

**Not found as current NI dealers:**

- Lindsay Cars: taken over by Ford Retail in 2008 and now TrustFord.
- Bairds Ford.
- "JMC Motors/Vans".
- Stanley Motor Works.

## Marketplaces and data sellers

- **UsedCarsNI:** not usable as a source.
  - Its terms forbid it: "You agree not to copy, distribute or modify content from
    usedcarsni.com without our express written consent." They also forbid any "robot spider,
    scraper or other automated means". Reusing an image costs £100.
  - There is no API or feed.
  - The dealer's licence to UsedCarsNI is non-exclusive, so dealers remain free to send their own
    stock to us.
  - Terms: https://www.usedcarsni.com/about_us.php?sec=7
- **DoneDeal:** has a dealer API, but its policy says it "is not intended for aggregation,
  redistribution, comparison platforms, marketplaces… unless explicitly approved in writing". It
  also needs each dealer's documented consent. _(snippet)_
- **Auto Trader Connect:** possible on paper, but uncertain.
  - The dealer nominates an "Integrator System Provider", and that provider needs its own licence
    agreement with Auto Trader. Auto Trader can refuse it.
  - Clause 2.4 lets the dealer's own stock records go to third parties.
  - Valuations and Auto Trader metrics may not go to third parties. Auto Trader owns "Generated
    Advert Content", such as its enriched descriptions and specs.
  - Business rules: https://www.autotrader.co.uk/partners/retailer/terms-and-conditions/auto-trader-connect
  - Contact: partner.support@autotrader.co.uk
- **Motors.co.uk:** a dealer can export its stock as CSV "delivered to an FTP location of your
  choice" by emailing feedqueries@motors.co.uk. _(snippet of the dealer feeds guide)_
- **eBay Motors Pro:** its "Upload credentials" let third parties push stock **into** eBay. There is
  no export. Not a route.
- **MarketCheck:** its terms forbid persisting "substantial portions of data" and competing with
  it. It gives no indemnity for data taken from other sites. Not usable without a negotiated
  licence.
- **Cazana:** no published licence; it sells pricing tools. Not a route.

## The route that works: the dealer's stock software

These providers already send NI dealers' stock to UsedCarsNI and other marketplaces. Adding a new
destination at the dealer's request is routine for them:

- **MotorDesk:** "feeds 50+ sales channels"; "New feeds and API integrations can be developed on
  request, usually free of charge". UsedCarsNI is one of its channels. https://motordesk.com/faq
- **Dragon2000:** sends stock to UsedCarsNI and other advertisers. The dealer asks its support team
  to add a destination.
- **Click Dealer:** the most common provider among the NI independents checked. It shows UsedCarsNI
  as a partner, and requests for new integrations go "through our team for review".
- **Spidersnet / Autopromotor:** "over 40 automotive marketplaces".
- **Car Dealer 5:** "can distribute stock to a range of compatible third-party advertising
  services".
- **Not confirmed:** GForces/Keyloop, AutoVici, Autoweb Design and DealerKit. Ask them.

**Steps:**

1. Publish a feed spec. We already import CSV, XML and JSON; add SFTP or HTTP push.
2. Sign each pilot dealer to a short licence covering their stock, photos and descriptions,
   excluding anything Auto Trader generated.
3. Have the dealer ask their provider to add SpecMyMotor as a destination.
4. Make MB Motors the first direct licence request, since its terms invite one.

## Competitor note

**Forecourt** is an NI-only listings site launched with 11 dealers. Listings are free, and it
offers "automatic stock uploads from dealers' own websites". This is the same dealer-consent
model. _(AM Online snippet; launch year not confirmed.)_
