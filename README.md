# Bloodhound

[![Build Status](https://github.com/stores-com/bloodhound/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/stores-com/bloodhound/actions?query=workflow%3Abuild+branch%3Amain)
[![Coverage Status](https://coveralls.io/repos/github/stores-com/bloodhound/badge.svg?branch=main&t=Bh7x2Q)](https://coveralls.io/github/stores-com/bloodhound?branch=main)
[![npm version](https://img.shields.io/npm/v/@stores.com/bloodhound)](https://www.npmjs.com/package/@stores.com/bloodhound)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![Elvis Presley & Bloodhound - Photo - 1964](https://res.cloudinary.com/mediocre/image/upload/v1562632498/rpkudq0xpyysdty9nkzk.jpg)

Bloodhound is a Node.js package that allows you to retrieve tracking data from shipping carriers (AAA Cooper, ABF Freight, Amazon, Averitt, Central Transport, DHL, Estes Express, FedEx, GOFO, Old Dominion, R+L Carriers, Roadrunner, Saia, TForce Freight, UniUni, UPS, USPS, XPO) in a common format.

This module was inspired by the excellent `shipit` module. We built Bloodhound to provide better support for parsing of timestamps (read more below).

## Features

**Common format**

Bloodhound interfaces with several carrier APIs and returns results in a single, unified format.
Each carrier activity/movement/scan is represented as an event with a description, geographic location (city/state), and timestamp.

**Timestamps**

When it comes to timestamps there are two types of carrier APIs: those that include a UTC offset which can be easily parsed as proper dates, and those that provide timestamp strings with no offset at all.

When Bloodhound encounters a timestamp without a UTC offset it interprets it in the `defaultTimezone` option, falling back to the local machine's timezone — except UPS, which falls back to UTC. Bloodhound does not geocode, so it cannot know the timezone of the event's own location: a scan in a different timezone than `defaultTimezone` will be off by the difference between them.

**Carrier Guessing**

Bloodhound can guess the carrier given a tracking number explicity through the `bloodhound.guessCarrier(trackingNumber)` method. Bloodhound will also try to guess the carrier when tracking a package without specifying a carrier when using the `bloodhound.track(trackingNumber)` method.

**Shipped/Delivered Dates**

Bloodhound also examines each of the activity/movement/scan events for "shipped" and "delievered" event types (beyond simple electronic events like "shipping label created" or "manifest file sent"). When a matching event type is encountered Bloodhound returns a `shippedAt` and `deliveredAt` date.

## Supported Carriers
- AAA Cooper
- ABF Freight
- Amazon
- Averitt
- Central Transport
- DHL
- Estes Express
- FedEx
- GOFO
- Old Dominion
- R+L Carriers
- Roadrunner
- Saia
- TForce Freight
- UniUni
- UPS
- USPS
- XPO

**Estimated Delivery Dates**

Bloodhound provides estimated delivery date information when available from carriers. This feature returns a date range with the earliest and latest expected delivery times, giving you a reliable delivery window for packages.

This feature is supported across all major carriers (Amazon, DHL, FedEx, UPS, and USPS) when the carrier provides this information. For carriers that only provide a single delivery date estimate, both `earliest` and `latest` will contain the same value.

Note that estimated delivery dates are dynamic and may change as packages move through the delivery network. Carriers update these estimates based on real-time shipping conditions, weather, and routing changes. It's recommended to track packages periodically to get the most current delivery estimates.

## Getting Started

```javascript
const Bloodhound = require('@stores.com/bloodhound');

const bloodhound = new Bloodhound({
    usps: {
        userId: 'USPS_USER_ID'
    }
});

const data = await bloodhound.track('tracking number', { carrier: 'USPS' });

console.log(data);
```

## API

### new Bloodhound(options)

Creates a new Bloodhound client. Each carrier requires a different combination of credentials (API keys, account numbers, passwords, user IDs, etc).

When Bloodhound encounters a timestamp without a UTC offset it interprets it in the `defaultTimezone` option, falling back to the local machine's timezone — except UPS, which falls back to UTC.

```javascript
const Bloodhound = require('@stores.com/bloodhound');

const bloodhound = new Bloodhound({
    abfFreight: {
        apiKey: 'YOUR_ABF_FREIGHT_API_KEY'
    },
    dhl: {
        apiKey: 'DHL API key from https://developer.dhl.com'
    },
    fedEx: {
        api_key: 'abcdefghijklmnopqrstuvwxyz',
        secret_key: 'abcdefghijklmnopqrstuvwxyz'
    },
    oldDominion: {
        password: 'YOUR_ODFL_COM_PASSWORD',
        username: 'YOUR_ODFL_COM_USERNAME'
    },
    rlCarriers: {
        apiKey: 'YOUR_RL_CARRIERS_API_KEY'
    },
    saia: {
        password: 'YOUR_SAIA_COM_PASSWORD',
        userId: 'YOUR_SAIA_COM_USER_ID'
    },
    ups: {
        client_id: 'YOUR_UPS_CLIENT_ID',
        client_secret: 'YOUR_UPS_CLIENT_SECRET'
    },
    usps: {
        userId: 'USPS_USER_ID'
    },
    xpo: {
        api_key: 'YOUR_XPO_API_KEY',
        password: 'YOUR_XPO_PASSWORD',
        username: 'YOUR_XPO_USERNAME'
    }
});

const data = await bloodhound.track('tracking number', 'FedEx');

console.log(data);
```

**aaaCooper**

The AAA Cooper carrier does not require any configuration. It reads AAA Cooper's public tracking page rather than AAA Cooper's API, which needs a token, so AAA Cooper can change it without notice. It works with 8-digit AAA Cooper tracking numbers (PRO numbers), with or without the dash and check digit after them. They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns AAA Cooper: pass the carrier, `'AAA Cooper'`.

**amazon**

The Amazon Shipping carrier does not require any configuration. It works with Amazon Shipping tracking numbers (TBA/TBM/TBC format).

**averitt**

The Averitt carrier does not require any configuration. It reads Averitt's public LTL tracking page (https://tools.averitt.com/tracking/ltl/by-id) rather than Averitt's API, which needs a key, so Averitt can change it without notice. It works with 10-digit Averitt PROs, and a PRO missing its leading zero gets it back. A PRO has no format that sets it apart from other carriers' numbers, so `guessCarrier()` never returns Averitt: pass the carrier, `'Averitt'` or `'Averitt Express'`. The page gives a pickup and a delivery date and place, so `events` holds at most those two, and `shippedAt` and `deliveredAt` match them.

**centralTransport**

The Central Transport carrier does not require any configuration. It uses the same lookup as Central Transport's public tracking page (https://www.centraltransport.com/tools/track-shipment), so Central Transport can change it without notice. It works with 9-digit Central Transport tracking numbers (PRO numbers). They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns Central Transport: pass the carrier, `'Central Transport'`. The page can't be linked to for one tracking number, so `url` is the page itself.

**estes**

The Estes Express carrier does not require any configuration. It uses the same lookup as Estes's public tracking page (https://www.estes-express.com/myestes/shipment-tracking/) rather than Estes's API, which is only open to its customers, so Estes can change it without notice. It works with 10-digit Estes tracking numbers (PRO numbers), with or without the dash after the third digit. They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns Estes: pass the carrier, `'Estes'` or `'Estes Express'`.

**gofo**

The GOFO Express carrier does not require any configuration. It works with GOFO tracking numbers (CR + 12 digits format).

**roadrunner**

The Roadrunner carrier does not require any configuration. It uses Roadrunner's tracking API, which is open to everyone. It works with 9-digit Roadrunner tracking numbers (PRO numbers), with or without the dash before the last digit. They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns Roadrunner: pass the carrier, `'Roadrunner'` or `'Roadrunner Freight'`.

**tforceFreight**

The TForce Freight carrier does not require any configuration. It submits the form on TForce Freight's public tracking page (https://www.tforcefreight.com/ltl/apps/Tracking) rather than calling TForce Freight's API, which is only open to its customers, so TForce Freight can change it without notice. It works with 9-digit TForce Freight tracking numbers (PRO numbers), and one missing its leading zero gets it back. TForce Freight tracking numbers can also be valid XPO ones, so `guessCarrier()` never returns TForce Freight: pass the carrier, `'TForce Freight'`.

**uniUni**

The UniUni carrier does not require any configuration. It works with UniUni tracking numbers (UUS + 16 letters and digits format). It uses the same lookup as UniUni's public tracking page rather than an issued API key, so UniUni can change it without notice.

**abfFreight**

The ABF Freight API requires an API key: https://arcb.com/tools/api. It works with 9-digit ABF Freight tracking numbers (PRO numbers), including any leading zero. They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns ABF Freight: pass the carrier, `'ABF Freight'` or `'ABF Freight Systems'`. The API gives the pickup, the delivery and the current status but no history, so `events` holds at most the pickup and the delivery.

**dhl**

The DHL API requires an API key: https://developer.dhl.com.

**defaultTimezone**

Carriers that return timestamps without a UTC offset — currently AAA Cooper, ABF Freight, Averitt, Central Transport, DHL, Pitney Bowes, R+L Carriers, Roadrunner, Saia, TForce Freight, USPS, and UPS Mail Innovations — have their event timestamps interpreted in this timezone.

If not provided, AAA Cooper, ABF Freight, Averitt, Central Transport, DHL, Pitney Bowes, R+L Carriers, Roadrunner, Saia, TForce Freight and USPS use the local machine's timezone, which means the same tracking number can produce different timestamps on different machines. Set it explicitly. UPS uses UTC instead, so a Mail Innovations scan is never interpreted in the timezone of whichever machine happens to be running.

```javascript
const bloodhound = new Bloodhound({
    defaultTimezone: 'America/Chicago'
});
```

**oldDominion**

The Old Dominion API requires the username and password of an odfl.com account: https://www.odfl.com. It works with Old Dominion tracking numbers (PRO numbers). They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns Old Dominion: pass the carrier, `'Old Dominion'`.

**rlCarriers**

The R+L Carriers API requires an API key: https://www.rlcarriers.com. It works with R+L tracking numbers (PRO numbers), which are 9 digits or 2 letters and 7 digits. They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns R+L Carriers: pass the carrier, `'R+L'` or `'R+L Carriers'`.

**saia**

The Saia API requires the user ID and password of a saia.com account. It works with 11-digit Saia tracking numbers (PRO numbers), with or without the dash and check digit after them. They have no format that sets them apart from other carriers' numbers, so `guessCarrier()` never returns Saia: pass the carrier, `'Saia'` or `'Saia LTL Freight'`.

**ups**

The UPS API requires OAuth 2.0 credentials (client_id and client_secret). You can obtain these credentials from the UPS Developer Portal: https://developer.ups.com/

**usps**

The USPS API requires OAuth 2.0 credentials (Consumer Key and Consumer Secret). You can obtain these credentials from the USPS Developer Portal by creating a USPS Business Account: https://developers.usps.com/getting-started

**xpo**

The XPO LTL API requires OAuth 2.0 credentials (api_key, username, and password). Contact XPO at LTLWebAPISupport@xpo.com to request API access.

### bloodhound.guessCarrier(trackingNumber)

Guesses the carrier of the specified tracking number.

```javascript
const carrier = bloodhound.guessCarrier('tracking number');
console.log(carrier);

```

### bloodhound.track(trackingNumber, [options])

Returns a promise that resolves with tracking data for the specified tracking number.

```javascript
const data = await bloodhound.track('tracking number', { carrier: 'USPS' });

console.log(data);
```

**Data**
```json
{
    "carrier": "USPS",
    "deliveredAt": "2019-06-30T18:03:00.000Z",
    "estimatedDeliveryDate": {
        "earliest": "2019-06-28T13:00:00.000Z",
        "latest": "2019-06-30T21:00:00.000Z"
    },
    "events": [
        {
            "address": {
                "city": "CARROLLTON",
                "country": "US",
                "state": "TX",
                "zip": "75010"
            },
            "date": "2019-06-30T18:03:00.000Z",
            "description": "Delivered, Front Door/Porch"
        },
        {
            "address": {
                "city": "CARROLLTON",
                "country": "US",
                "state": "TX",
                "zip": "75010"
            },
            "date": "2019-05-13T17:32:00.000Z",
            "description": "Sorting Complete"
        }
    ],
    "raw": {},
    "shippedAt": "2019-05-13T17:32:00.000Z",
    "url": "https://tools.usps.com/go/TrackConfirmAction?qtc_tLabels1=..."
}
```