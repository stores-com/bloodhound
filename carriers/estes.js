const async = require('async');

function Estes() {
    this.track = async (trackingNumber) => {
        // Often written with a dash after the third digit, which Estes doesn't accept
        trackingNumber = trackingNumber.replace(/-/g, '');

        const results = {
            carrier: 'Estes Express',
            events: [],
            url: `https://www.estes-express.com/myestes/shipment-tracking/?type=PRO&query=${encodeURIComponent(trackingNumber)}`
        };

        // A 4xx is a permanent answer for this tracking number, so it is not retried. A transport failure has no status
        // to judge and stays retryable.
        results.raw = await async.retry({ errorFilter: err => !(err?.cause?.status >= 400 && err?.cause?.status < 500) }, async () => {
            const response = await fetch(`https://myestes-api.estes-express.com/shipmenttracking/history?pro=${encodeURIComponent(trackingNumber)}`, {
                signal: AbortSignal.timeout(30000)
            });

            // A tracking number Estes doesn't know is a 404 with empty data
            if (!response.ok && response.status !== 404) {
                throw new Error(`${response.status} ${response.statusText}`, { cause: response });
            }

            return await response.json();
        });

        const shipment = results.raw.data[0];

        if (!shipment) {
            return results;
        }

        // The pickup and the delivery have no location of their own
        const parties = {
            Delivery: shipment.consigneeParty,
            Pickup: shipment.shipperParty
        };

        // Grouped by location, with the latest status last
        const statuses = shipment.movementHistory.flatMap(movement => movement.statusHistory.map(status => ({
            ...status,
            address: (movement.location || parties[movement.id])?.address
        }))).reverse();

        results.events = statuses.map(status => ({
            address: {
                city: status.address?.city,
                state: status.address?.state,
                zip: status.address?.postalCode
            },
            date: new Date(`${status.referenceDate}T${status.referenceTime}`),
            description: status.expandedStatus
        }));

        results.deliveredAt = results.events[statuses.findIndex(status => status.conciseStatus === 'Delivered')]?.date;
        results.shippedAt = results.events[statuses.findIndex(status => status.conciseStatus === 'Departed Pickup Location')]?.date;

        return results;
    };
}

module.exports = Estes;
