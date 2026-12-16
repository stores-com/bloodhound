const OldDominionClient = require('@stores.com/old-dominion');

const DELIVERED_STATUS = 'Delivered';
const SHIPPED_STATUS = 'Pickup Completed';

function OldDominion(options) {
    const oldDominion = new OldDominionClient(options);

    this.track = async (trackingNumber) => {
        const results = {
            carrier: 'Old Dominion',
            events: [],
            url: `https://www.odfl.com/us/en/tools/trace-track-ltl-freight.html?proNumbers=${encodeURIComponent(trackingNumber)}`
        };

        try {
            results.raw = await oldDominion.trackShipment({ referenceNumber: trackingNumber, referenceType: 'PRO' });
        } catch (err) {
            // A tracking number Old Dominion doesn't know isn't an error. The 404 is in the body of a 200 response.
            if (err.json?.errors?.[0]?.errorCode === 404) {
                return results;
            }

            throw err;
        }

        // Newest first, like the other carriers
        const scans = results.raw.traceInfo[0].trackTraceDetail;

        results.events = scans.map(scan => ({
            address: {
                city: scan.city,
                state: scan.state,
                zip: scan.zipCode
            },
            date: new Date(scan.dateTime),
            // An In Transit scan says what happened in its desc. Most other scans have none.
            description: scan.desc || scan.status
        }));

        // Old Dominion adds a Delivery Confirmed scan later, so it isn't the delivery time
        results.deliveredAt = results.events[scans.findIndex(scan => scan.status === DELIVERED_STATUS)]?.date;
        results.shippedAt = results.events[scans.findIndex(scan => scan.status === SHIPPED_STATUS)]?.date;

        return results;
    };
}

module.exports = OldDominion;
