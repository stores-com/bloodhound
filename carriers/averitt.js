const async = require('async');
const moment = require('moment-timezone');

const DATE_FORMAT = 'MM/DD/YYYY h:mm A';

function Averitt(options) {
    this.track = async (trackingNumber) => {
        // Averitt PROs are 10 digits. A PRO written without its leading zero gets it back.
        trackingNumber = trackingNumber.padStart(10, '0');

        const url = `https://tools.averitt.com/tracking/trackLTLById?searchType=LTL&serviceType=LTL&trackPro=${encodeURIComponent(trackingNumber)}`;

        const results = {
            carrier: 'Averitt',
            events: [],
            url: url
        };

        // A 4xx is a permanent answer for this PRO, so it is not retried. A transport failure has no status to judge and
        // stays retryable.
        const html = await async.retry({ errorFilter: err => !(err?.cause?.status >= 400 && err?.cause?.status < 500) }, async () => {
            const response = await fetch(url, {
                signal: AbortSignal.timeout(30000)
            });

            if (!response.ok) {
                throw new Error(`${response.status} ${response.statusText}`, { cause: response });
            }

            return await response.text();
        });

        results.raw = html;

        // A PRO Averitt doesn't know comes back on the search form, listed under this heading
        if (html.includes('The Following Entries Are Invalid')) {
            return results;
        }

        if (!html.includes('Status</h6>')) {
            throw new Error('Averitt tracking page has no shipment status');
        }

        // Returns the value beside a label in the page's result lists. Averitt shows "-" for a value it doesn't have.
        const field = (label) => {
            const value = html.match(new RegExp(`item-label">${label}</span>\\s*<span class="ae-result-list--item-val">([^<]*)<`))?.[1].replace(/\s+/g, ' ').trim();

            return value === '-' ? undefined : value;
        };

        const pickupDateTime = field('Pickup Date / Time:');

        if (pickupDateTime) {
            const originPoint = field('Origin Point:').split(', ');

            results.shippedAt = moment.tz(pickupDateTime, DATE_FORMAT, true, options.defaultTimezone).toDate();

            results.events.push({
                address: {
                    city: originPoint[0],
                    state: originPoint[1]
                },
                date: results.shippedAt,
                description: 'Picked Up'
            });
        }

        const deliveryDate = field('Date:');

        if (deliveryDate) {
            const deliveryPoint = field('Delivery Point:').split(', ');

            results.deliveredAt = moment.tz(`${deliveryDate} ${field('Time:')}`, DATE_FORMAT, true, options.defaultTimezone).toDate();

            results.events.unshift({
                address: {
                    city: deliveryPoint[0],
                    state: deliveryPoint[1]
                },
                date: results.deliveredAt,
                description: 'Delivered'
            });
        }

        return results;
    };
}

module.exports = Averitt;
