const async = require('async');
const moment = require('moment-timezone');

function AAACooper(options) {
    this.track = async (trackingNumber) => {
        const url = `https://www.aaacooper.com/pwb/Transit/ProTrackResults.aspx?ProNum=${encodeURIComponent(trackingNumber)}&AllAccounts=true`;

        const results = {
            carrier: 'AAA Cooper',
            events: [],
            url: url
        };

        // A 4xx is a permanent answer for this tracking number, so it is not retried. A transport failure has no status
        // to judge and stays retryable.
        results.raw = await async.retry({ errorFilter: err => !(err?.cause?.status >= 400 && err?.cause?.status < 500) }, async () => {
            const response = await fetch(url, {
                signal: AbortSignal.timeout(30000)
            });

            if (!response.ok) {
                throw new Error(`${response.status} ${response.statusText}`, { cause: response });
            }

            return await response.text();
        });

        if (/PRO NOT FOUND IN SYSTEM|IT HAS BEEN VOIDED/.test(results.raw)) {
            return results;
        }

        // Rows are date, time and description, newest first
        for (const row of results.raw.matchAll(/_lblDate">([^<]*)<[\s\S]*?_lblTime">([^<]*)<[\s\S]*?_lblDescription">([^<]*)</g)) {
            const description = row[3].replace(/\s+/g, ' ').trim();

            // The pickup, the delivery and the arrival at the destination end with a city and state
            const location = description.match(/(?:In|Service Center) (.+), ([A-Z]{2})$/);

            results.events.push({
                address: {
                    city: location?.[1],
                    state: location?.[2]
                },
                date: moment.tz(`${row[1]} ${row[2]}`, 'YYYY-MM-DD HH:mm', true, options.defaultTimezone).toDate(),
                description: description
            });
        }

        if (!results.events.length) {
            throw new Error('AAA Cooper tracking page has no shipment history');
        }

        results.deliveredAt = results.events.find(event => event.description.startsWith('Delivered To Consignee'))?.date;
        results.shippedAt = results.events.find(event => event.description.startsWith('Shipment Picked Up'))?.date;

        return results;
    };
}

module.exports = AAACooper;
