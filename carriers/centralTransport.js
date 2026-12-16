const async = require('async');
const moment = require('moment-timezone');

const parseDate = require('../util/parseDate');

// A 4xx is a permanent answer for this tracking number, so it is not retried. A transport failure has no status to
// judge and stays retryable.
function post(path, body) {
    return async.retry({ errorFilter: err => !(err?.cause?.status >= 400 && err?.cause?.status < 500) }, async () => {
        const response = await fetch(`https://www.centraltransport.com${path}`, {
            body: JSON.stringify(body),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            signal: AbortSignal.timeout(30000)
        });

        if (!response.ok) {
            throw new Error(`${response.status} ${response.statusText}`, { cause: response });
        }

        const json = await response.json();

        return json.d;
    });
}

function CentralTransport(options) {
    this.track = async (trackingNumber) => {
        // Central Transport's lookup doesn't accept dashes
        trackingNumber = trackingNumber.replace(/-/g, '');

        const results = {
            carrier: 'Central Transport',
            events: [],
            url: 'https://www.centraltransport.com/tools/track-shipment'
        };

        results.raw = await post('/webservices/ctservice.asmx/GetTraceLegStatus', {
            data: {
                items: [{ id: 0, number: trackingNumber }],
                type: '1',
                typeName: 'PRO'
            }
        });

        // How Central Transport answers for a tracking number it doesn't know
        if (results.raw.ServerResponseFailed) {
            return results;
        }

        const shipment = results.raw.ShipmentInfo[0];

        // The history is only returned with the key from the first response
        results.raw = await post('/tools/track-shipment.aspx/GetTrackDetails', {
            pro: trackingNumber,
            proNumKey: shipment.ProNumKey
        });

        // Days and the items in them are newest first
        results.events = results.raw.TrackingHistories.flatMap(day => day.HistoryItems.map(item => {
            const location = item.CityState.split(', ');

            return {
                address: {
                    city: location[0],
                    state: location[1]
                },
                date: moment.tz(`${day.Date} ${item.Time}`, 'dddd, D MMMM YYYY hh:mm:ss A', options.defaultTimezone).toDate(),
                description: item.StatusMessage
            };
        }));

        // The history can leave out the delivery
        if (shipment.IsDelivered) {
            results.deliveredAt = parseDate(shipment.StatusDate, 'M/D/YYYY h:mm A', options.defaultTimezone);
        }

        results.shippedAt = results.events.find(event => event.description === 'Picked Up')?.date;

        return results;
    };
}

module.exports = CentralTransport;
