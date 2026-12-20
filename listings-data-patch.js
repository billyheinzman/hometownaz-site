// ============================================================
// LISTINGS DATA PATCH — applies after data-listings.js loads
// Rewritten 2026-08-20. Last hand-update 2026-09-19 (99th Ave closed 9/12).
//
// What this file does NOW:
//   1. Attaches locally-hosted 12-photo galleries (images/listings/<mls>/01..12.jpg)
//      to our own listings, wherever the MLS feed put them.
//   2. Injects listings of ours that are OUTSIDE the Sun City West export
//      (different city = never in textexport__37), so they still appear on
//      our-listings.html.
//
// What it NO LONGER does (and must never do again):
//   • It does not override price, beds, baths, sqft, or status from stale data.
//     Those come from the MLS refresh. The old version was pinned to a
//     5/16/2026 export and was still showing SOLD homes as ACTIVE.
//   • It does not force listings into a bucket. The feed decides.
//
// Idempotent — safe to load twice.
// ============================================================
(function () {
  if (typeof ACTIVE_LISTINGS === 'undefined' || !ACTIVE_LISTINGS) {
    console.warn('[listings-patch] ACTIVE_LISTINGS not found — load this AFTER data-listings.js');
    return;
  }
  ACTIVE_LISTINGS.active = ACTIVE_LISTINGS.active || [];
  ACTIVE_LISTINGS.pending = ACTIVE_LISTINGS.pending || [];
  ACTIVE_LISTINGS.ucb = ACTIVE_LISTINGS.ucb || [];
  ACTIVE_LISTINGS.recentClosings = ACTIVE_LISTINGS.recentClosings || [];

  // --- 1. Local photo galleries -------------------------------------------
  // Add an MLS number here only after images/listings/<mls>/01.jpg..12.jpg exist.
  var GALLERIES = [
    '6908216', // 14418 W GUNSIGHT DR
    '6945254', // 15119 W LAS BRIZAS LN
    '6949374', // 19511 N 143RD DR
    '6970611', // 15808 W HERITAGE DR
    '6980826', // 14141 W ROBERTSON DR
    '6995008', // 17404 N 99TH AVE #102  (Sun City — injected below)
    '7012683', // 14430 W PARADA DR
    '7015019', // 14029 W RICO DR
    '7027759'  // 12429 W EVENINGSIDE DR
  ];

  function gal(mls) {
    var g = [];
    for (var i = 1; i <= 12; i++) g.push('images/listings/' + mls + '/' + (i < 10 ? '0' : '') + i + '.jpg');
    return g;
  }

  // --- 2. Our listings that live outside the SCW MLS export ----------------
  // Update these by hand when status or price changes — nothing else refreshes them.
  var OFF_FEED = [
    {
      // 1948 E Morrow Dr, Phoenix 85024 | MLS 7086407, listed 10/1/2026.
      // Phoenix address, so it never appears in the Sun City West or Surprise
      // exports. Update price/status here by hand until it closes.
      // NOTE: lat/lon below are APPROXIMATE (Hillsdale, N Phoenix). Replace with
      // the real Geo Lat/Geo Lon from ARMLS so the map pin lands on the house.
      _bucket: 'active',
      mls: '7086407',
      addr: '1948 E MORROW DR',
      price: 564900,          // reduced from $574,900 (Dec 2026)
      origPrice: 574900,
      type: 'SF', dwelling: 'Single Family Residence',
      beds: 3, baths: 2, sqft: 1586, psf: 356.18, yr: 1988,
      dom: 80, listDate: '2026-10-01', lotsqft: 8568,
      model: '', marketing: 'Hillsdale',
      status: 'active',
      // MLS feed never carries this home, so its photos are set here by hand.
      photo: 'https://images.homes.com/listings/102/0852611415-964721732/1948-e-morrow-dr-phoenix-az-primaryphoto.jpg',
      extraPhotos: [
        'https://images.homes.com/listings/214/2852611415-964721732/1948-e-morrow-dr-phoenix-az-buildingphoto-5.jpg',
        'https://images.homes.com/listings/214/1001076415-964721732/1948-e-morrow-dr-phoenix-az-buildingphoto-6.jpg',
        'https://images.homes.com/listings/214/6852611415-964721732/1948-e-morrow-dr-phoenix-az-buildingphoto-7.jpg'
      ],
      lat: 33.6565, lon: -112.0395, zip: '85024',
      subdiv: 'HILLSDALE LOT 1-106 TR A',
      remarks: 'Single-level Hillsdale home on a cul-de-sac lot. New in 2026: roof, HVAC, water heater and every kitchen appliance. Granite counters in the kitchen and both baths, tile in the main living areas, laminate in the bedrooms, fresh paint and new fixtures throughout. PebbleTec pool with new pump, filter and valve, resurfaced decking, and a fenced gated yard. Video doorbell and cameras convey.',
      garage: 2, carport: 0, pool: true, azRoom: false, golfLot: false, common: false,
      agency: 'HomeSmart (CRIL38)', agent: 'Lona King',
      isOurListing: true, isPriceReduced: true, isNewListing: false,
      url: 'https://www.homes.com/property/1948-e-morrow-dr-phoenix-az/d9vt50tsqmte1/?dk=p6myz7k4dt3pd'
    },
    {
      _bucket: 'recentClosings',          // closed 9/12/2026, $190,000
      mls: '6995008',
      addr: '17404 N 99TH AVE #102',
      price: 190000,
      origPrice: 214900,
      type: 'CN', dwelling: 'Apartment Style/Flat',
      beds: 1, baths: 1, sqft: 832, psf: 228.37, yr: 1985,
      dom: 160, lotsqft: 0,
      model: 'PLAN A', marketing: 'The Heritage',
      status: 'closed', photo: '',
      lat: 33.639, lon: -112.271, zip: '85373',
      subdiv: 'HERITAGE SUN CITY',
      remarks: 'Single-level Heritage condo in Sun City with covered parking and community amenities.',
      garage: 0, carport: 1, pool: false, azRoom: false, golfLot: false, common: false,
      agency: 'HomeSmart (CRIL38)', agent: 'Lona King',
      isOurListing: true, isPriceReduced: false, isNewListing: false,
      soldPrice: 190000, soldRatio: 0.8841, closeDate: '2026-09-12'
    }
  ];

  function findByMls(mls) {
    var buckets = ['active', 'pending', 'ucb', 'recentClosings'];
    for (var b = 0; b < buckets.length; b++) {
      var arr = ACTIVE_LISTINGS[buckets[b]];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] && arr[i].mls === mls) return { arr: arr, idx: i, bucket: buckets[b] };
      }
    }
    return null;
  }

  OFF_FEED.forEach(function (src) {
    if (findByMls(src.mls)) return;              // feed has it now — feed wins
    var entry = Object.assign({}, src);
    var bucket = entry._bucket;
    delete entry._bucket;
    ACTIVE_LISTINGS[bucket].push(entry);
  });

  // --- 2b. Our listings in other communities (The Grand, Sun City ...) -------
  // tools/build-listings.py copies them into ACTIVE_LISTINGS.oursElsewhere.
  var OE = ACTIVE_LISTINGS.oursElsewhere || {};
  ['active', 'pending', 'ucb', 'recentClosings'].forEach(function (b) {
    (OE[b] || []).forEach(function (r) {
      if (!r || !r.mls || findByMls(r.mls)) return;
      ACTIVE_LISTINGS[b] = ACTIVE_LISTINGS[b] || [];
      ACTIVE_LISTINGS[b].push(r);
    });
  });
  if (ACTIVE_LISTINGS.recentClosings) ACTIVE_LISTINGS.recentClosings.sort(function (a, b) { return String(b.closeDate || '').localeCompare(String(a.closeDate || '')); });

  // --- 3. Homes.com pages for our listings (shown as "On Homes.com") -------
  // Homes.com links need the home's own ID, so add each new listing's link here.
  var HOMES_COM = {
    '7095582': 'https://www.homes.com/property/14854-w-domingo-ln-sun-city-west-az/0frtlfyv9l8le/',
    '7095502': 'https://www.homes.com/property/13607-w-pyracantha-dr-sun-city-west-az/c1hbn2qk1jgrq/',
    '7095507': 'https://www.homes.com/property/15626-w-heritage-dr-sun-city-west-az-unit-45/m8zs0ngnktzz5/',
    '7098038': 'https://www.homes.com/property/15421-w-sentinel-dr-sun-city-west-az/jpvbs14zrf4bj/',
    '7088722': 'https://www.homes.com/property/13664-w-ravenswood-dr-sun-city-west-az/b9vjx47zy0ed5/',
    '7115465': 'https://www.homes.com/property/13422-w-crown-ridge-dr-sun-city-west-az-unit-1f/0vxn372mfwdc1/',
    '7098041': 'https://www.homes.com/property/12931-w-prospect-dr-sun-city-west-az/b882p28pk4nl6/',
    '7086407': 'https://www.homes.com/property/1948-e-morrow-dr-phoenix-az/d9vt50tsqmte1/',
    '7108711': 'https://www.homes.com/property/13504-w-robin-ln-sun-city-west-az/dwm3y2gheg54g/',
    '7108716': 'https://www.homes.com/property/13514-w-oxbow-dr-sun-city-west-az/kfb39jeb9zkyc/'
  };
  ['active', 'pending', 'ucb', 'recentClosings', 'comingSoon'].forEach(function (b) {
    (ACTIVE_LISTINGS[b] || []).forEach(function (l) {
      if (!l || !l.isOurListing) return;
      var u = HOMES_COM[l.mls];
      if (u) l.homesUrl = u;
    });
  });

  GALLERIES.forEach(function (mls) {
    var found = findByMls(mls);
    if (found) found.arr[found.idx].gallery = gal(mls);
  });

  console.log('[listings-patch] galleries attached · ours active:',
    ACTIVE_LISTINGS.active.filter(function (l) { return l.isOurListing; }).length,
    '· pending:',
    ACTIVE_LISTINGS.pending.filter(function (l) { return l.isOurListing; }).length,
    '· closed:',
    ACTIVE_LISTINGS.recentClosings.filter(function (l) { return l.isOurListing; }).length);
})();
