/**
 * Plain-English descriptions of catalogue options, shown when you hover over (or tap) an option.
 * Keyed "Make:CODE". Kept general on purpose — what the option does and why people want it —
 * so they stay true across model years and markets. Pack contents are listed separately from
 * the catalogue's `packContents`, so descriptions don't repeat them. A test checks every
 * non-paint catalogue entry has one.
 */
export const OPTION_DESCRIPTIONS: Record<string, string> = {
  // --- BMW wheels -------------------------------------------------------------------------------
  "BMW:780": "The standard-size alloy for SE and Sport models: a simple V-spoke design.",
  "BMW:790M": "M Sport double-spoke alloys in a darker Orbit Grey finish.",
  "BMW:848M": "M Sport double-spoke alloys, the usual wheel on later M Sport cars.",
  "BMW:791M": "Larger 19-inch M double-spoke alloys with a two-tone (bicolour) finish.",
  "BMW:792M": "Larger 19-inch M double-spoke alloys in Cerium Grey.",
  "BMW:1T6":
    "M3 wheels with a larger rear than front (staggered), in Orbit Grey. 19-inch front, 20-inch rear.",
  "BMW:1T7": "The staggered style 825M M3 wheels in Jet Black.",
  "BMW:1T8": "Staggered style 826M M3 wheels with a two-tone (bicolour) finish.",
  "BMW:1T9": "Staggered style 826M M3 wheels in Jet Black.",
  // --- BMW upholstery ---------------------------------------------------------------------------
  "BMW:MAH7": "BMW's standard leather for the 3 Series, in black with contrast stitching.",
  "BMW:MAMU": "Vernasca leather in a dark brown (Mocha).",
  "BMW:MAPQ": "Vernasca leather in a light tan (Cognac).",
  "BMW:MAOI": "Vernasca leather in a pale cream (Oyster).",
  "BMW:VATQ":
    "Softer Merino leather on the seats and more of the cabin, in a two-tone Tartufo brown.",
  "BMW:VBTQ": "Merino leather covering the whole cabin, including the dashboard, in Tartufo.",
  // --- BMW seats and comfort --------------------------------------------------------------------
  "BMW:481": "Front seats with more side support and an adjustable thigh cushion.",
  "BMW:48C":
    "Lightweight carbon-fibre racing-style seats. Very supportive, but firmer and harder to get in and out of.",
  "BMW:494": "Heating in both front seats.",
  "BMW:453": "Fans in the front seats that cool you on hot days.",
  "BMW:459": "Electric adjustment for the driver's seat, with buttons to save positions.",
  "BMW:248": "A heated steering wheel rim for cold mornings.",
  "BMW:322": "Unlock, start and lock the car with the key in your pocket.",
  "BMW:403": "An electric glass roof panel that tilts and slides open.",
  "BMW:430": "Mirrors that darken automatically when lights behind you would dazzle you.",
  "BMW:4UR": "Adjustable coloured lighting strips around the cabin at night.",
  "BMW:302": "A factory alarm with interior movement sensing.",
  // --- BMW technology ---------------------------------------------------------------------------
  "BMW:6U3":
    "The larger screens: a 12.3-inch digital instrument display and a large central screen with navigation.",
  "BMW:610": "Projects speed, directions and warnings onto the windscreen in your line of sight.",
  "BMW:6NW": "A pad that charges compatible phones without a cable.",
  "BMW:6WD": "Lets passengers connect their devices to the internet through the car.",
  "BMW:6U8": "Control some functions, like volume, with hand movements in front of the screen.",
  "BMW:688": "An upgraded sound system with more speakers and a more powerful amplifier.",
  // --- BMW driver assistance and lights ---------------------------------------------------------
  "BMW:3AG": "A camera showing what's behind the car when reversing.",
  "BMW:5DN":
    "Self-parking plus a 360-degree view around the car, so you can see kerbs and obstacles.",
  "BMW:508":
    "Sensors in the front and rear bumpers that beep and show how close you are to obstacles.",
  "BMW:5AS": "Warns you if you drift out of your lane or are about to hit something ahead.",
  "BMW:5AU":
    "BMW's fuller assistance package: cruise control that keeps a set distance and can stop and go in traffic, plus steering help on motorways.",
  "BMW:5AL": "Prepares the car for a likely crash: tightens belts and closes windows.",
  "BMW:5AC": "Switches between high and low beam for you so you don't dazzle other drivers.",
  "BMW:5A2": "LED headlights in place of halogen bulbs.",
  "BMW:552": "LED headlights that turn into corners and adjust their beam to the road.",
  "BMW:5AZ": "BMW's laser high beam, which lights the road much further ahead than LEDs.",
  // --- BMW performance and exterior -------------------------------------------------------------
  "BMW:337":
    "The sportier look and feel: M bodykit, sports seats, M steering wheel and lowered suspension.",
  "BMW:704": "Firmer, lower suspension for sharper handling.",
  "BMW:2VF":
    "Electronically adjustable dampers: switch between a comfortable and a firmer, sportier ride.",
  "BMW:2NH": "Bigger brakes with blue (or red) callipers, for harder use.",
  "BMW:2NK":
    "Carbon ceramic brakes: very strong, resist fading on track and save weight. Expensive to replace.",
  "BMW:2T4": "An electronically controlled differential that helps put power down out of corners.",
  "BMW:2TB": "Quicker gear changes and steering-wheel paddles.",
  "BMW:7ME":
    "Raises the top-speed limiter (to about 180 mph on the M3) and includes a BMW driver training day.",
  "BMW:715": "M Sport front and rear bumpers and side skirts.",
  "BMW:760": "Gloss black window surrounds and trim instead of chrome.",
  "BMW:7M9": "Extends the gloss black trim to more parts of the car, such as the lights.",
  "BMW:71C": "Carbon-fibre mirror caps, front splitter, rear diffuser and spoiler.",
  // --- BMW packs --------------------------------------------------------------------------------
  "BMW:ZGM": "A bundle of everyday comfort extras, cheaper than buying them one by one.",
  "BMW:Z0J": "BMW's main technology bundle, centred on the head-up display and better audio.",
  "BMW:Z0C": "Better headlights and automatic high beam.",
  "BMW:ZMS": "Adds bigger brakes, the M differential and gloss black trim to an M Sport car.",
  // --- Audi -------------------------------------------------------------------------------------
  "Audi:9S8":
    "A 12.3-inch screen in place of the dials, which can show a full-width navigation map.",
  "Audi:KS1": "Projects speed, directions and warnings onto the windscreen in your line of sight.",
  "Audi:9VS": "A premium Bang & Olufsen sound system with speakers that add height to the sound.",
  "Audi:KA2": "A camera showing what's behind the car when reversing.",
  "Audi:7X2": "Parking sensors at both the front and the rear.",
  "Audi:8T5": "Cruise control that keeps a set distance from the car ahead.",
  "Audi:8T6": "Holds a set speed, or stops you going over a set limit.",
  "Audi:3FU": "A large glass roof whose front section opens.",
  "Audi:4I3": "Unlock, start and lock the car with the key in your pocket.",
  "Audi:6XL":
    "Door mirrors that fold electrically, dim automatically, are heated and remember positions.",
  "Audi:4A3": "Heating in both front seats.",
  "Audi:QQ2": "Adjustable coloured LED lighting around the cabin at night.",
  "Audi:8G4":
    "Headlights that keep high beam on but black out the parts that would dazzle other drivers.",
  "Audi:8IY":
    "Headlights that keep high beam on but black out the parts that would dazzle other drivers (facelift design).",
  "Audi:8IT": "LED headlights without the matrix high beam.",
  "Audi:WB3": "Keyless entry and the Bang & Olufsen sound system together.",
  "Audi:WB4": "Audi's technology bundle. Its contents varied by year, so check the car.",
  "Audi:WB7": "Extra interior and exterior lighting.",
  // --- Porsche Taycan ---------------------------------------------------------------------------
  "Porsche:9VJ":
    "Porsche's top sound system, by Burmester: 21 speakers and about 1,455 watts. Standard on some Turbo S cars.",
  "Porsche:JH1":
    "A separate touchscreen in front of the passenger, so they can run navigation, music and climate without reaching across.",
  "Porsche:KS1":
    "Projects speed, directions and warnings onto the windscreen in your line of sight.",
  "Porsche:8LH":
    "A drive-mode dial on the steering wheel (including Sport Plus), a stopwatch on the dashboard and a short power boost for overtaking.",
  "Porsche:0N5":
    "The rear wheels steer slightly: tighter turning in car parks and more stability at speed.",
  "Porsche:9R1":
    "A thermal camera that spots people and animals in the dark beyond your headlights.",
  "Porsche:1BK":
    "Air springs with adaptive dampers: a smoother ride, adjustable ride height, and it lowers at speed.",
  "Porsche:3FG": "A fixed glass roof over the whole cabin.",
  "Porsche:4D3": "Fans in the front seats that cool you on hot days.",
  "Porsche:4A4": "Heating in the front and rear seats.",
  // --- Mercedes-Benz C-Class (W205) -------------------------------------------------------------
  "Mercedes-Benz:218": "A camera showing what's behind the car when reversing.",
  "Mercedes-Benz:220":
    "Sensors in the front and rear bumpers that beep and show how close you are to obstacles.",
  "Mercedes-Benz:235":
    "The car steers itself into parallel and bay spaces while you control the pedals.",
  "Mercedes-Benz:241":
    "Electric driver's seat that remembers positions, with the steering column and mirrors.",
  "Mercedes-Benz:249": "Mirrors that darken automatically when lights behind you would dazzle you.",
  "Mercedes-Benz:258":
    "Warns of a likely collision ahead and brakes automatically if you don't react.",
  "Mercedes-Benz:413": "A large glass roof whose front section tilts and slides open.",
  "Mercedes-Benz:440": "Holds a set speed on the motorway.",
  "Mercedes-Benz:486": "Lowered, firmer suspension for sharper handling.",
  "Mercedes-Benz:500": "Door mirrors that fold electrically when you lock the car.",
  "Mercedes-Benz:513": "Reads speed-limit signs and shows the limit in the instruments.",
  "Mercedes-Benz:531":
    "Mercedes' top infotainment system: large screen, navigation with live traffic, and more.",
  "Mercedes-Benz:551": "A factory alarm with interior protection.",
  "Mercedes-Benz:631": "LED headlights in place of halogen bulbs.",
  "Mercedes-Benz:736": "Open-pore black ash wood trim on the dashboard and doors.",
  "Mercedes-Benz:772": "The AMG Line front apron and side skirts.",
  "Mercedes-Benz:782": "AMG Line 18-inch multi-spoke alloys, with wider tyres at the rear.",
  "Mercedes-Benz:810":
    "Burmester surround sound: more speakers and a more powerful amplifier than the standard system.",
  "Mercedes-Benz:871": "The boot opens and closes electrically at the press of a button.",
  "Mercedes-Benz:873": "Heating in both front seats.",
  "Mercedes-Benz:877": "Adjustable coloured lighting around the cabin at night.",
  "Mercedes-Benz:889": "Unlock, start and lock the car with the key in your pocket.",
  "Mercedes-Benz:141A": "Mercedes' hard-wearing man-made leather, in black.",
  "Mercedes-Benz:P29":
    "The AMG Line cabin, typically sports seats, an AMG sports steering wheel and AMG floor mats.",
  "Mercedes-Benz:P31":
    "The AMG Line look outside, typically AMG bodystyling, AMG alloys and lowered sports suspension.",
  "Mercedes-Benz:P17": "Unlock, start and lock the car with the key in your pocket.",
  "Mercedes-Benz:P44":
    "Mercedes' parking bundle. The datacard doesn't list its contents; check the individual parking options.",
  "Mercedes-Benz:P49":
    "A bundle of mirror features. The datacard doesn't list its contents; check the individual mirror options.",
  "Mercedes-Benz:U22": "Adjustable lower-back support in the front seats.",
  "Mercedes-Benz:U25": "Door sills that light up when you open the doors.",
};
