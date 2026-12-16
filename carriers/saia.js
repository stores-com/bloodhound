const moment = require('moment-timezone');

const SaiaClient = require('@stores.com/saia');

const parseDate = require('../util/parseDate');

function Saia(options) {
    const saia = new SaiaClient(options);

    this.track = async (trackingNumber) => {
        // Often written with a dash before the check digit, which Saia's API doesn't accept
        trackingNumber = trackingNumber.replace(/-/g, '');

        const results = {
            carrier: 'Saia',
            events: [],
            url: `https://www.saia.com/track/details;pro=${encodeURIComponent(trackingNumber)}`
        };

        try {
            results.raw = await saia.getByProNumber(trackingNumber);
        } catch (err) {
            // A tracking number Saia doesn't know isn't an error
            if (err.json?.errors?.[0]?.code === 'DNF') {
                return results;
            }

            throw err;
        }

        // Newest first, like the other carriers. A single item isn't in an array.
        results.events = [].concat(results.raw.History.HistoryItem || []).map(item => ({
            address: {
                city: item.City,
                state: item.State
            },
            date: parseDate(item.ActivityDateTime, moment.ISO_8601, options.defaultTimezone),
            description: item.Activity
        }));

        if (results.raw.CurrentStatus === 'Delivered') {
            results.deliveredAt = parseDate(results.raw.DeliveryDateTime, moment.ISO_8601, options.defaultTimezone);
        }

        if (results.raw.PickupDateTime) {
            results.shippedAt = parseDate(results.raw.PickupDateTime, moment.ISO_8601, options.defaultTimezone);
        }

        return results;
    };
}

module.exports = Saia;
