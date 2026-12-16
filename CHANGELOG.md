# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [5.4.0] - 2026-12-15
### Added
- Old Dominion carrier (`carriers/oldDominion.js`). Uses Old Dominion's Tracking API through `@stores.com/old-dominion`, which needs the `username` and `password` of an odfl.com account in the `oldDominion` option. `track()` accepts carrier `'old dominion'`. `guessCarrier()` never returns Old Dominion: its tracking numbers have no format that sets them apart from other carriers' numbers
    - `shippedAt` is the Pickup Completed scan and `deliveredAt` is the Delivered scan. Old Dominion adds a Delivery Confirmed scan later, which stays in `events` only
    - Timestamps carry a UTC offset, so `defaultTimezone` doesn't apply
    - A tracking number Old Dominion doesn't know returns empty `events`
- Roadrunner carrier (`carriers/roadrunner.js`). Needs no configuration: it uses Roadrunner's tracking API (https://webservices.rrts.com/TrackWebApi), which is open to everyone. `track()` accepts carrier `'roadrunner'` or `'roadrunner freight'`, and a tracking number with or without its dash
    - `shippedAt` is the picked-up comment (`PU`) and `deliveredAt` is the delivered comment (`DEL` or `DES`). The calculated due date (`DUE`) isn't something that happened, so it's left out of `events`
    - Only the pickup and the delivery have an address. The other comments name a terminal in their text
    - Timestamps have no UTC offset and are interpreted in `defaultTimezone`
- Estes Express carrier (`carriers/estes.js`). Needs no configuration: it calls the same endpoint as Estes's public tracking page (https://www.estes-express.com/myestes/shipment-tracking/) instead of Estes's API, which is only open to its customers, so Estes can change it without notice. `track()` accepts carrier `'estes'` or `'estes express'`, and a tracking number with or without its dash
    - `shippedAt` is the Departed Pickup Location status and `deliveredAt` is the Delivered status
    - `events` keep Estes's order, so the delivery is the newest event even when Estes recorded an earlier one a few minutes after it
    - Timestamps carry a UTC offset, so `defaultTimezone` doesn't apply
- AAA Cooper carrier (`carriers/aaaCooper.js`). Needs no configuration: it reads AAA Cooper's public tracking page instead of AAA Cooper's API, which needs a token, so AAA Cooper can change it without notice. `track()` accepts carrier `'aaa cooper'`, and a tracking number with or without its dash
    - `shippedAt` is the picked-up row and `deliveredAt` is the delivered row
    - Only the pickup, the arrival at the destination and the delivery have an address. The other rows name a service center in their text
    - A voided tracking number returns empty `events`, the same as an unknown one
    - The page's dates have no UTC offset and are interpreted in `defaultTimezone`
- Central Transport carrier (`carriers/centralTransport.js`). Needs no configuration: it calls the same endpoints as Central Transport's public tracking page (https://www.centraltransport.com/tools/track-shipment), so Central Transport can change them without notice. `track()` accepts carrier `'central transport'`, and a tracking number with or without dashes
    - `shippedAt` is the Picked Up status. `deliveredAt` comes from the shipment's summary, since the history can leave out the delivery
    - Central Transport answers an unknown tracking number with "We were not able to create tracking report at this time" and nothing that sets it apart from a problem on its side, so that answer returns empty `events`
    - Timestamps have no UTC offset and are interpreted in `defaultTimezone`
- Saia carrier (`carriers/saia.js`). Uses Saia's shipment web service through `@stores.com/saia`, which needs the `userId` and `password` of a saia.com account in the `saia` option. `track()` accepts carrier `'saia'` or `'saia ltl freight'`, and a tracking number with or without its check digit
    - `deliveredAt` is the delivery time of a shipment whose status is Delivered. A shipment that was Delivered to Partner isn't delivered yet
    - The delivery time is the driver's arrival. The Delivered event is when the driver left, so it can be a few minutes later
    - `shippedAt` is the pickup time. It's midnight when a partner carrier picked the shipment up
    - Timestamps have no UTC offset and are interpreted in `defaultTimezone`. A date in an unknown format rejects
    - A tracking number Saia doesn't know returns empty `events`
- ABF Freight carrier (`carriers/abfFreight.js`). Uses ABF Freight's tracking API through `@stores.com/abf-freight`, which needs an `apiKey` in the `abfFreight` option. `track()` accepts carrier `'abf freight'` or `'abf freight systems'`
    - The API has no history, so `events` holds at most two: the pickup (`shippedAt`) and the delivery (`deliveredAt`)
    - Dates have no UTC offset and are interpreted in `defaultTimezone`. A date in an unknown format rejects
    - A tracking number ABF Freight doesn't know returns empty `events`
- R+L Carriers carrier (`carriers/rlCarriers.js`). Uses R+L's ShipmentTracing API through `@stores.com/rl-carriers`, which needs an `apiKey` in the `rlCarriers` option. `track()` accepts carrier `'r+l'` or `'r+l carriers'`
    - `shippedAt` is the picked-up status (`PKP`) and `deliveredAt` is the delivery time of a shipment whose status is Delivered
    - Timestamps have no UTC offset and are interpreted in `defaultTimezone`. A date in an unknown format rejects
    - A tracking number R+L doesn't know returns empty `events`

## [5.3.0] - 2026-12-15
### Added
- TForce Freight carrier (`carriers/tforceFreight.js`). Needs no configuration: it submits the form on TForce Freight's public tracking page (https://www.tforcefreight.com/ltl/apps/Tracking) instead of calling TForce Freight's Tracking API, which is only open to its customers, so TForce Freight can change it without notice. `track()` accepts carrier `'tforce freight'`. `guessCarrier()` never returns TForce Freight: its 9-digit tracking numbers can also pass XPO's check digit
- A tracking number shorter than 9 digits gets its leading zeros back
- `events` are the page's Shipment Progress rows. `shippedAt` is the picked-up row and `deliveredAt` is the delivered row
- The page's dates have no UTC offset and are interpreted in `defaultTimezone`, like Averitt, DHL, Pitney Bowes and USPS
- A tracking number TForce Freight doesn't know returns empty `events`. A page with no result for the tracking number rejects, so a change to the page surfaces as an error instead of empty `events`. A 4xx is not retried

## [5.2.0] - 2026-12-10
### Added
- Averitt carrier (`carriers/averitt.js`). Needs no configuration: it reads Averitt's public LTL tracking page (https://tools.averitt.com/tracking/ltl/by-id) instead of Averitt's PRO Tracking API, which needs a key, so Averitt can change it without notice. `track()` accepts carrier `'averitt'` or `'averitt express'`. `guessCarrier()` never returns Averitt: a 10-digit PRO has no format that sets it apart from other carriers' numbers
- A PRO shorter than 10 digits gets its leading zeros back, since Averitt finds a PRO only by all 10 digits
- `events` holds at most two: the pickup (origin point, `shippedAt`) and the delivery (delivery point, `deliveredAt`). The page's Shipment Progression table was empty on every PRO checked, so it is not read
- The page's dates have no UTC offset and are interpreted in `defaultTimezone`, like DHL, Pitney Bowes and USPS
- A PRO Averitt lists as invalid returns empty `events`. A page with no shipment status rejects, so a change to the page surfaces as an error instead of empty `events`. A 4xx is not retried

## [5.1.2] - 2026-12-02
### Fixed
- Amazon, GOFO, OnTrac and UniUni return `events` newest first, like the other carriers and the README example (#198). They returned them oldest first, so `events[0]` was the first scan instead of the latest. `shippedAt` and `deliveredAt` are unchanged

## [5.1.1] - 2026-11-26
### Fixed
- DHL: a tracking number the UTAPI doesn't know (404) returns empty `events` instead of rejecting, the same as DHL eCommerce Solutions. Retrying or logging that rejection only repeated an answer that cannot change

## [5.1.0] - 2026-10-16
### Added
- UniUni carrier (`carriers/uniUni.js`). Needs no configuration: it calls the same endpoint as UniUni's public tracking page (https://www.uniuni.com/tracking/), with the key that page sends, so UniUni can change or block it without notice. `guessCarrier()` recognizes UniUni tracking numbers (`UUS` + 16 letters and digits) and `track()` accepts carrier `'uniuni'`
- Event timestamps are Unix seconds, so `defaultTimezone` doesn't apply. Each event's address is where the scan happened (`city`/`province`); UniUni's `pathAddr` repeats the destination city on every scan and is not used
- `shippedAt` is the first in-network scan (Gateway transit in, 199, or any later milestone). Order received (190, 1870) is electronic only. `deliveredAt` is a 203, 216 or 228 scan. Both lists come from the milestone grouping in UniUni's tracking page
- `estimatedDeliveryDate` comes from UniUni's `estimate_time` (a date with no time), parsed as UTC midnight like USPS
- A tracking number UniUni doesn't know returns empty `events` instead of rejecting. A 4xx is not retried

## [5.0.0] - 2026-10-15
### Removed
- **BREAKING:** the Freight Club carrier. Freight Club's owner, Cymax, is closing. `options.freightClub` is ignored, `guessCarrier()` no longer returns `'Freight Club'`, and `track()` with carrier `'freight club'` or `'freightclub'` now rejects as an unsupported carrier. The `freight-club` dependency is gone

## [4.2.0] - 2026-08-13
### Added
- Freight Club carrier (`carriers/freightClub.js`) via the `freight-club` package (`~0.0.2`), configured with `options.freightClub.api_token`. Tracks by Freight Club tracking number (`FCT` + digits, recognized by `guessCarrier()`); `shippedAt`/`deliveredAt` derive from Freight Club's documented `TrackingCategory` enumeration rather than description strings, and events sort by Freight Club's `SortOrder` before reversing to most-recent-first
- Freight Club timestamps carry no UTC offset and are interpreted in `defaultTimezone`, like DHL, Pitney Bowes and USPS
- A tracking number Freight Club doesn't know (or has no scans for yet) answers 400 with `Error Code 8100` in the body — that returns empty `events` instead of rejecting. The code is matched on `err.text` because the body is a bare JSON string, not an `errors[]` envelope, so the `HttpError` message stays `400 Bad Request`

## [4.1.0] - 2026-08-05
### Changed
- FedEx: auth and HTTP now go through `@stores.com/fedex` (`~0.5.1`) instead of a hand-rolled client. Same endpoints, same 30 second timeout, same response shape. `isTrackingNumberValid()`, the `output.alerts` WARNING check, `async.retry` and all event normalization stay in `carriers/fedEx.js`
- FedEx: a 4xx, a 200 carrying an `errors[]` envelope, and a WARNING alert now cost one lookup instead of five — only a 5xx or an error with no status at all is retried. Same reasoning as the DHL change in 4.0.1: a permanent answer is not worth a second call, and the wasted calls are what earn a rate limit
- FedEx: a 200 with a non-JSON body now rejects with a `SyntaxError` instead of `@stores.com/http-error`. It still rejects rather than returning empty `events`. A non-2xx carrying `output.alerts` now rejects with `HttpError` instead of the alert text — FedEx documents alerts on a 200, so that path is unobserved
- `memory-cache` is no longer a direct dependency; `@stores.com/fedex` owns the token cache. The install tree is unchanged, since `@stores.com/ups`, `@stores.com/usps` and `@stores.com/xpo` already depend on it
- Every carrier's `track()` is now `async` and resolves with the results object instead of taking a `callback(err, data)`. Errors reject rather than arriving as a first argument. `bloodhound.track()` is unaffected — it has returned a promise since 4.0.0 and still throws a `TypeError` if handed a callback — so this only reaches consumers who deep-require a carrier module directly (`require('@stores.com/bloodhound/carriers/ups')`), which is undocumented but resolvable because the package has no `exports` map
- **BREAKING for deep-require consumers:** `carriers/fedEx.js`'s `getAccessToken()` is `async` and returns the token instead of taking a callback
- Carrier `track()` no longer accepts a callback in the options position. `_options` defaults to `{}`, so `track(trackingNumber)` still works. `carriers/gofo.js` and `carriers/onTrac.js` take only a tracking number — they never read the options argument, which also means neither honours `minDate`

## [4.0.2] - 2026-07-31
### Added
- `engines` now declares `node >= 18`. Five carriers (`amazon`, `dhl`, `fedEx`, `gofo`, `onTrac`) call global `fetch` and `AbortSignal.timeout`, neither of which is available unflagged before Node 18, so a Node 16 consumer installed cleanly and then failed at request time with no warning from npm

### Fixed
- Pitney Bowes: parse a scan's `eventDate`/`eventTime` strictly when there is no `eventTimeOffset`. Moment was accepting input that did not match `YYYY-MM-DD HH:mm:ss` and filling in the rest, so a truncated `2026-03-3` became March 3rd — a real date 27 days off — and a missing `eventTime` became midnight. Those flowed into `events[].date`, `deliveredAt` and `shippedAt` indistinguishable from real scans. A malformed timestamp now yields an Invalid Date, which a caller can detect

## [4.0.1] - 2026-07-30
### Changed
- Updated dhl-ecommerce-solutions to `~1.0.0`, which drops callback support. Nothing changes for Bloodhound consumers: `carriers/dhlEcommerceSolutions.js` has awaited its single call into that package since #181, and 1.0.0 keeps the same 10 second default timeout and the same `@stores.com/http-error` error shape, so the `err.cause.status` checks are unaffected. 1.0.0 also accepts a per-call `timeout` in a new second options argument, which Bloodhound does not pass

### Fixed
- DHL: stop retrying a 4xx. There are three `async.retry` wrappers on a DHL lookup, each defaulting to 5 attempts and each previously retrying every failure regardless of status: one inside `carriers/dhlEcommerceSolutions.js`, one in `carriers/dhl.js` around that call, and one around the UTAPI it falls through to. The first two multiply rather than add, so a 429 from DHL eCommerce Solutions cost 25 lookups before the UTAPI was tried at all, and a tracking number DHL does not have cost 5 there plus 5 against the UTAPI. A 4xx is a permanent answer for that tracking number, and the wasted calls are what earn the 429 that produces the next failure. Every 4xx now costs one call per endpoint. Transport failures and 5xx still retry as before
- XPO and Pitney Bowes: detect a not-found tracking number by response status rather than by error message — the same fix 4.0.0 made for DHL eCommerce Solutions. Both siblings raise `@stores.com/http-error`, whose message is `"<status> <statusText>"`, and the reason phrase is chosen by the origin rather than normalised by anything: a 404 arriving as `"404 NOT FOUND"` was turned into a hard error instead of an empty `events` array. `@stores.com/http-error` 1.2.0 also replaces that message outright with the response body's `errors[]` text, which would break the check a second way once those two packages move off `~1.0.0`. `err.cause.status` is unaffected by either

## [4.0.0] - 2026-07-30
### Added
- OnTrac: recognize the `D` + 14 digits tracking number format (e.g. `D10000000000001`) in `isTrackingNumberValid()`, so `guessCarrier()` resolves it to OnTrac
- UPS: `defaultTimezone` now applies to UPS. Mail Innovations shipments return no `gmtDate`, `gmtTime` or `gmtOffset` anywhere in the response — only a facility-local `date` and `time` with no offset — so those activities are interpreted in `defaultTimezone`. Unlike DHL, Pitney Bowes and USPS, UPS assumes UTC when `defaultTimezone` is not set rather than the host machine's timezone. Activities that do carry `gmtDate`/`gmtTime` are unaffected

### Changed
- **BREAKING:** DHL and USPS event timestamps are now interpreted in `defaultTimezone` (falling back to the host machine's timezone) instead of the timezone geocoded from the event's location. A scan in a different timezone than `defaultTimezone` will be off by the difference between them, which can move a date across midnight. Set `defaultTimezone` explicitly
- **BREAKING:** DHL `events[].address.city` now comes from the UTAPI's `addressLocality` rather than the geocoder, and `events[].address.state` is `undefined` — the UTAPI has no state field, so it was previously only available via geocoding
- **BREAKING:** USPS `events[].address.city` and `.state` are no longer corrected by the geocoder, so they are returned exactly as USPS supplies them
- **BREAKING:** DHL and FedEx use native `fetch` instead of the deprecated `request` module, and reject with `@stores.com/http-error` rather than a plain `Error`. `err.name` is `"HttpError"` and `err.message` is `"<status> <statusText>"` — replaced entirely by the response body's `errors[]` text when it carries any — with the `Response` on `err.cause`, so the status is `err.cause.status`. FedEx previously rejected with `http-errors`, which put the status on `err.status`/`err.statusCode`; DHL previously rejected with a plain `Error` whose message was `"<status> <method> <url> <body>"`. Code that inspects an error's type, message text or `status` property needs updating
- Updated dhl-ecommerce-solutions to ~0.5.0 (async/await, native fetch, `@stores.com/http-error`)

### Removed
- **BREAKING:** `bloodhound.track()` no longer accepts a callback and always returns a promise. The signature is now `track(trackingNumber, [options])`. Passing a function in either the options or the callback position throws a `TypeError` rather than silently returning a promise the caller never awaits, so callers must `await` the returned promise (or attach `.then()`/`.catch()`) instead
- **BREAKING:** removed geocoding. `util/geography.js` is gone, along with the `geocoder` and `pettyCache` options and the `node-geocoder`, `petty-cache`, `tz-lookup` and `us-states-normalize` dependencies. `GOOGLE_API_KEY` is no longer read
- Removed the `request` module. `carriers/dhl.js` and `carriers/fedEx.js` required it without it ever being declared as a dependency — it resolved transitively through `node-geocoder`, so removing geocoding would have broken them at require time on a fresh install
- Removed the `http-errors` dependency, replaced by `@stores.com/http-error`, and the `xml2js` dependency, which nothing required

### Fixed
- UPS: skip an activity whose timestamp is incomplete instead of failing the whole request. A missing `gmtDate` threw a `TypeError` that discarded every other activity for the shipment, and a missing `gmtTime` produced an Invalid Date that flowed into `deliveredAt`/`shippedAt`. Only an activity that cannot be placed in time at all is dropped now
- DHL eCommerce Solutions: detect a not-found tracking number by response status rather than by error message. 0.5.0 raises `@stores.com/http-error` — whose message is `"404 Not Found"` rather than `"Not Found"`, and is replaced entirely by the carrier's own text when the response body carries an `errors[]` array — so the previous exact-match check would have stopped recognizing a 404 and turned it into a hard error instead of falling through to the DHL UTAPI
- OnTrac: `shippedAt` is no longer set from an `EXRL` scan. OnTrac reports `EXRL` as "Not Yet Received" with no location, meaning the label exists but the carrier does not have the package yet, so `shippedAt` now comes from the first `ORIG` scan. Affected packages will report a later `shippedAt` than before
- UPS: `gmtDate`/`gmtTime` are already UTC, so appending `gmtOffset` shifted every event timestamp a second time. Event dates, `shippedAt` and `deliveredAt` for non-UTC facilities were offset-hours too late
- UPS: read `stateProvince` rather than `state` for `address.state`, which was always `undefined`

## [3.5.3] - 2026-05-02
### Fixed
- DHL UTAPI: recognize `"PROCESSED THROUGH USPS SORT FACILITY"` as a shipped status so `shippedAt` is populated for DHL eCommerce packages already in the USPS network

## [3.5.2] - 2026-04-07
### Fixed
- Fixed event sorting — replace broken `.reverse()` with proper date descending sort

## [3.5.1] - 2026-04-07
### Fixed
- Changed default Pitney Bowes tracking carrier from `FDR` (Newgistics) to `USPS`

## [3.5.0] - 2026-04-07
### Changed
- Updated pitney-bowes to v1.0.0 (async/await, native fetch, `@stores.com/http-error`)
- Replaced callback-based `pitneyBowesClient.tracking()` with Promise-based call
- Removed `async.retry` wrapper from Pitney Bowes carrier

### Added
- Added comprehensive tests for Pitney Bowes carrier (tracking events, delivered/shipped detection, city blacklist, Newgistics carrier, 404 handling, minDate filtering, IMB tracking)

## [3.4.3] - 2026-03-10
### Fixed
- Fixed USPS `shippedAt`/`deliveredAt` never being set with v3r2 API. The API returns `statusCategory` at the top level only, not on individual `trackingEvents`. Added fallback to check top-level `statusCategory`.
- Added `'On the Way'` to `SHIPPED_STATUS_CATEGORIES` to match v3r2 API values.
- Fixed CI workflow to use `USPS_CLIENT_ID`/`USPS_CLIENT_SECRET` instead of legacy `USPS_USERID`.
- Fixed invalid characters test to expect empty results instead of an error, matching v3r2 API behavior.

## [3.4.0] - 2026-03-02
### Added
- Added configurable `defaultTimezone` option.
- Skip geocoding when `GOOGLE_API_KEY` is not set.

## [3.3.0] - 2026-02-18
### Changed
- Migrated USPS carrier integration to use the @stores.com/usps package.

## [3.2.0] - 2026-02-18
### Added
- Added OnTrac tracking support for LaserShip-origin tracking numbers (1LS, LS, LX/LA/LI/LH/LE/LN prefixes).

## [3.1.0] - 2026-02-12
### Added
- Added XPO Logistics LTL tracking support for PRO number tracking numbers.

## [3.0.0] - 2026-02-12
### Changed
- Renamed package from `@mediocre/bloodhound` to `@stores.com/bloodhound`.

## [2.4.0] - 2025-12-04
### Added
- Added GOFO Express tracking support for CR-prefixed tracking numbers.

## [2.3.0] - 2025-09-11
### Changed
- Migrated UPS carrier integration to use the new OAuth 2.0 API via @mediocre/ups package.
  - **BREAKING**: Configuration changed from `accessKey`, `username`, `password` to `client_id`, `client_secret`
  - Improved timezone handling using GMT offsets provided by the new API
  - Simplified implementation by delegating to @mediocre/ups package

### Improved
- UPS tracking now uses the modern REST API with better reliability
- Timezone handling for UPS events is now more accurate with GMT offsets

## [2.2.0] - 2025-07-30
### Added
- Added estimatedDeliveryDate support across Amazon, DHL, FedEx, UPS and USPS carriers.

## [2.1.0] - 2025-06-27
### Added
- Added Amazon Shipping tracking support for TBA/TBM/TBC tracking numbers.

## [2.0.0] - 2024-08-30
### Changed
- Migrated the FedEx carrier integration away from the deprecated WSDL endpoints to the new OAuth/JSON endpoints.

## [1.13.0] - 2024-05-08
### Changed
- Updated DHL to use "description" and "remark" fields (see https://developer.dhl.com/api-reference/shipment-tracking?language_content_entity=en#release-notes-section/ecommerce-status-code).

## [1.12.0] - 2024-05-08
### Changed
- Updated FedEx to return the most recent tracking number data when FedEx creates a duplicate tracking number.

## [1.11.0] - 2021-06-13
### Changed
- Updated DHL to use DHL eCommerce Solutions first if configured.

## [1.10.0] - 2021-06-13
### Changed
- Updated DHL to use DHL eCommerce Solutions if configured.

## [1.9.0] - 2021-06-08
### Changed
- Updated the DHL API to use https://developer.dhl.com/api-reference/shipment-tracking.

## [1.8.1] - 2021-07-31
### Changed
- Updated the pitney-bowes module to ~0.3.0.

## [1.8.0] - 2021-07-27
### Changed
- Changed the tracking page URL for Pitney Bowes.

## [1.7.5] - 2021-03-17
### Changed
- Changed the default URL for USPS to use https (instead of http).
