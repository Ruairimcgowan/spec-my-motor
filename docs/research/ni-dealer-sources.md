# Northern Ireland car listings: who lets us use them? (9–10 Dec 2026)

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

## Classifieds sites (checked 10 Dec 2026)

**Short answer:** no classifieds site offers a lawful way to read its car ads.

- Every site reserves its rights in its terms.
- DoneDeal, UsedCarsNI and PistonHeads also block car aggregators by name in robots.txt.
- eBay's API is the only official read route, and its conditions rule out mixing eBay ads into
  our results.

| Site                     | Verdict                      | What it would take                                                          |
| ------------------------ | ---------------------------- | --------------------------------------------------------------------------- |
| Gumtree UK               | Written agreement needed     | A data deal with Gumtree.com Ltd                                            |
| Facebook Marketplace     | Not usable                   | Nothing realistic                                                           |
| eBay UK Motors           | API only, tight conditions   | eBay Partner Network approval and a separate eBay block                     |
| DoneDeal                 | Written agreement needed     | A licence; its API excludes aggregators unless approved in writing          |
| PistonHeads (CarGurus)   | Not usable without a licence | A licence from CarGurus UK                                                  |
| Preloved                 | Written agreement needed     | A licence from JPLC Ltd                                                     |
| Motors.co.uk (Cazoo)     | Written agreement needed     | A syndication deal; dealer stock only, so dealer feeds cover it anyway      |
| Friday-Ad, NI newspapers | Unconfirmed; assume reserved | Low value for NI; no NI paper has a live motors classifieds section or feed |

- **Gumtree:**
  - Its terms say "You agree not to copy, distribute or modify content from Gumtree without our
    express written consent", and ban "any robot spider, scraper or other automated means".
  - There is no public or partner read API.
  - Sellers grant Gumtree a non-exclusive licence, so Gumtree could license the ads to us, but
    we have no rights of our own.
  - Terms: https://www.gumtree.com/termsofuse
- **Facebook Marketplace:**
  - Facebook says "Collection of data on Facebook through automated means is prohibited unless
    you have express written permission from Facebook".
  - Marketplace and vehicle catalogue APIs only let sellers push listings in; nothing reads them
    out.
  - The Meta Content Library is for non-profit researchers only.
- **eBay UK Motors:**
  - The Browse API covers eBay UK, but production access is for approved partners.
  - Its licence requires that eBay content "may not be co-mingled or combined with non-eBay
    Content" and is no more than 6 hours older than eBay's own site.
  - It bans using eBay content to build "any site or service competitive to eBay Services".
  - Many car ads are auctions or classified ads, which the API only returns if we ask for them.
  - So eBay could only appear as a separate, eBay-branded section.
  - Licence: https://developer.ebay.com/develop/get-started/api-license-agreement
- **DoneDeal:** bans "any robot, spider… or other automated device… to access, retrieve or index
  any portion of the Website" _(snippet)_. Its robots.txt blocks the car aggregators oodlebot and
  OOYYO by name.
- **PistonHeads:**
  - Allows "personal and non-commercial use" only, and bans "systematic extraction of data".
  - Its robots.txt disallows `/classifieds/used-cars/uk*`.
  - Terms: https://www.pistonheads.com/terms-and-conditions
- **Preloved:** "You must not use any part of the Content on Preloved for commercial purposes
  without obtaining a licence".

**Legal background:**

- **Innoweb v Wegener (CJEU C-202/12, 2013):** a meta-search engine over car-ad sites infringed
  database right. It offered the same kind of search form, searched the other site in real time
  and showed the results in its own format. That is exactly what a search across classifieds
  would be.
- **Ryanair v PR Aviation (C-30/14):** a site's terms can forbid scraping even where database
  right doesn't apply.
- **Private sellers:** their ads contain names, phone numbers and locations, which UK GDPR
  protects. Bulk copying would need a documented legitimate-interests case and notices to people
  we never dealt with. The ICO calls scraping "invisible processing".

**Conclusion:** classifieds are only possible through written licences. Private-seller stock is
out of reach for the pilot; dealer stock comes through dealer feeds.

## Competitor note

**Forecourt** is an NI-only listings site that launched in October 2025 with 11 dealers. Listings
are free, and it offers "automatic stock uploads from dealers' own websites", the same
dealer-consent model. It is also a possible early partner. _(AM Online snippet.)_
