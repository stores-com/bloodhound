const RLCarriersClient = require('@stores.com/rl-carriers');

const parseDate = require('../util/parseDate');

// R+L writes 2 PM as 02:00:00 PM in the history and as 14:00:00 PM in the delivery date. This reads both.
const DATE_FORMAT = 'MM/DD/YYYY HH:mm:ss A';

function RLCarriers(options) {
    const rlCarriers = new RLCarriersClient(options);

    this.track = async (trackingNumber) => {
        const results = {
            carrier: 'R+L Carriers',
            events: [],
            url: `https://www.rlcarriers.com/freight/shipping/shipment-tracing?pro=${encodeURIComponent(trackingNumber)}&docType=PRO&source=web`
        };

        results.raw = await rlCarriers.getShipmentTracing({ traceNumbers: trackingNumber, traceType: 'PRO' });

        if (!results.raw.Shipments) {
            if (results.raw.Errors.length) {
                throw new Error(results.raw.Errors[0].ErrorMessage);
            }

            // A tracking number R+L doesn't know has no shipments and no errors
            return results;
        }

        const shipment = results.raw.Shipments[0];

        // Oldest first
        const statuses = [...shipment.StatusHistory].reverse();

        results.events = statuses.map(status => ({
            address: {
                city: status.City,
                state: status.State,
                zip: status.ZipCode
            },
            date: parseDate(`${status.Date} ${status.Time}`, DATE_FORMAT, options.defaultTimezone),
            description: status.Description
        }));

        if (shipment.ShortStatus === 'Delivered') {
            results.deliveredAt = parseDate(`${shipment.DeliveryDate.Date} ${shipment.DeliveryDate.Time}`, DATE_FORMAT, options.defaultTimezone);
        }

        results.shippedAt = results.events[statuses.findIndex(status => status.StatusCode === 'PKP')]?.date;

        return results;
    };
}

module.exports = RLCarriers;
