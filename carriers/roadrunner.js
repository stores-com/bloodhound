const async = require('async');
const moment = require('moment-timezone');

const DELIVERED_CODES = ['DEL', 'DES'];

function Roadrunner(options) {
    this.track = async (trackingNumber) => {
        // Often written with a dash before the last digit, which Roadrunner's API doesn't accept
        trackingNumber = trackingNumber.replace(/-/g, '');

        const results = {
            carrier: 'Roadrunner Freight',
            events: [],
            url: `https://tools.rrts.com/LTLTrack/?searchValues=${encodeURIComponent(trackingNumber)}`
        };

        // A 4xx is a permanent answer for this tracking number, so it is not retried. A transport failure has no status
        // to judge and stays retryable.
        results.raw = await async.retry({ errorFilter: err => !(err?.cause?.status >= 400 && err?.cause?.status < 500) }, async () => {
            const response = await fetch(`https://webservices.rrts.com/TrackWebApi/api/values/${encodeURIComponent(trackingNumber)}`, {
                signal: AbortSignal.timeout(30000)
            });

            if (!response.ok) {
                throw new Error(`${response.status} ${response.statusText}`, { cause: response });
            }

            return await response.json();
        });

        const shipment = results.raw.SearchResults[0].Shipment;

        // A tracking number Roadrunner doesn't know has no shipment
        if (!shipment) {
            return results;
        }

        // Oldest first. DUE is a calculated due date, which can be in the future, rather than something that happened.
        const comments = shipment.Comments.filter(comment => comment.ActivityCode !== 'DUE').reverse();

        // The other comments name a terminal in their text and have no address
        const addresses = {
            DEL: shipment.Consignee,
            DES: shipment.Consignee,
            PU: shipment.Origin
        };

        results.events = comments.map(comment => ({
            address: {
                city: addresses[comment.ActivityCode]?.City,
                state: addresses[comment.ActivityCode]?.State,
                zip: addresses[comment.ActivityCode]?.PostalCode
            },
            date: moment.tz(comment.StatusDateTime, options.defaultTimezone).toDate(),
            // The text starts with its own copy of the date and time
            description: comment.StatusComment.replace(/^\d+\/\d+\/\d+ \d+:\d+ [AP]M /, '')
        }));

        results.deliveredAt = results.events[comments.findIndex(comment => DELIVERED_CODES.includes(comment.ActivityCode))]?.date;
        results.shippedAt = results.events[comments.findIndex(comment => comment.ActivityCode === 'PU')]?.date;

        return results;
    };
}

module.exports = Roadrunner;
