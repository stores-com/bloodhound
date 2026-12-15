const async = require('async');
const moment = require('moment-timezone');

const DATE_FORMAT = 'MM/DD/YYYY hh:mm A';
const DELIVERED_DESCRIPTION = 'SHIPMENT HAS BEEN DELIVERED TO THE CONSIGNEE.';
const SHIPPED_DESCRIPTION = 'SHIPMENT HAS BEEN PICKED-UP.';
const TRACKING_URL = 'https://www.tforcefreight.com/ltl/apps/Tracking';

async function getPage(options) {
    const response = await fetch(TRACKING_URL, { ...options, signal: AbortSignal.timeout(30000) });

    if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`, { cause: response });
    }

    const html = await response.text();

    return {
        cookie: response.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; '),
        // The page writes punctuation and spaces as character references, such as &#x2F; for a slash
        html: html.replace(/&#x([0-9A-F]+);/gi, (reference, code) => String.fromCodePoint(parseInt(code, 16)))
    };
}

function TForceFreight(options) {
    this.track = async (trackingNumber) => {
        // TForce Freight tracking numbers are 9 digits. One written without its leading zero gets it back.
        trackingNumber = trackingNumber.padStart(9, '0');

        const results = {
            carrier: 'TForce Freight',
            events: [],
            url: `${TRACKING_URL}?proNumbers=${encodeURIComponent(trackingNumber)}`
        };

        // A 4xx is a permanent answer for this tracking number, so it is not retried. A transport failure has no status
        // to judge and stays retryable.
        const html = await async.retry({ errorFilter: err => !(err?.cause?.status >= 400 && err?.cause?.status < 500) }, async () => {
            // The tracking form is only accepted with the token and cookies the page was served with
            const form = await getPage();

            const page = await getPage({
                body: new URLSearchParams({
                    __RequestVerificationToken: form.html.match(/name="__RequestVerificationToken" type="hidden" value="([^"]+)"/)?.[1],
                    ProNumbers: trackingNumber
                }),
                headers: { cookie: form.cookie },
                method: 'POST'
            });

            return page.html;
        });

        results.raw = html;

        // Related shipments are listed along with the one asked for, each in its own card
        const card = html.split('class="card trackingResultCard"').slice(1).find(card => card.includes(`>${trackingNumber} </span>`));

        if (!card) {
            throw new Error('TForce Freight tracking page has no result for this tracking number');
        }

        // Shipment Progress rows are location, date, time, activity and trailer, newest first. A tracking number TForce
        // Freight doesn't know has no rows.
        for (const row of card.matchAll(/<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>\s*<td>([^<]*)<\/td>/g)) {
            const cells = row.slice(1).map(cell => cell.replace(/\s+/g, ' ').trim());
            const location = cells[0].split(', ');

            results.events.push({
                address: {
                    city: location[0],
                    state: location[1]
                },
                date: moment.tz(`${cells[1]} ${cells[2]}`, DATE_FORMAT, true, options.defaultTimezone).toDate(),
                description: cells[3]
            });
        }

        results.deliveredAt = results.events.find(event => event.description === DELIVERED_DESCRIPTION)?.date;
        results.shippedAt = results.events.find(event => event.description === SHIPPED_DESCRIPTION)?.date;

        return results;
    };
}

module.exports = TForceFreight;
