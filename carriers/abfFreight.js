const moment = require('moment-timezone');

const ABFFreightClient = require('@stores.com/abf-freight');

// ABF Freight writes the delivery date and the pickup date differently in the same response
const DATE_FORMATS = ['MM/DD/YYYY h:mm A', 'YYYY-MM-DD h:mm A'];

function ABFFreight(options) {
    const abfFreight = new ABFFreightClient(options);

    function parseDate(date, time) {
        const result = moment.tz(`${date} ${time}`, DATE_FORMATS, true, options.defaultTimezone);

        if (!result.isValid()) {
            throw new Error(`ABF Freight date "${date} ${time}" is not in a known format`);
        }

        return result.toDate();
    }

    this.track = async (trackingNumber) => {
        const results = {
            carrier: 'ABF Freight',
            events: [],
            url: `https://view.arcb.com/nlo/tools/tracking/${encodeURIComponent(trackingNumber)}`
        };

        try {
            results.raw = await abfFreight.trackShipment({ RefNum: trackingNumber, RefType: 'A' });
        } catch (err) {
            // A tracking number ABF Freight doesn't know isn't an error
            if (err.json?.errors?.[0]?.code === '5') {
                return results;
            }

            throw err;
        }

        const shipment = results.raw.SHIPMENTS.SHIPMENT;

        // ABF Freight gives the pickup, the delivery and the current status, but no history
        if (shipment.SHORTSTATUS2 === 'Delivered') {
            results.deliveredAt = parseDate(shipment.DELIVERYDATE, shipment.DELIVERYTIME);

            results.events.push({
                address: {
                    city: shipment.CONSIGNEECITY,
                    state: shipment.CONSIGNEESTATE,
                    zip: shipment.CONSIGNEEZIP
                },
                date: results.deliveredAt,
                description: 'Delivered'
            });
        }

        if (shipment.PICKUP) {
            results.shippedAt = parseDate(shipment.PICKUP, shipment.PICKUPTIME);

            results.events.push({
                address: {
                    city: shipment.SHIPPERCITY,
                    state: shipment.SHIPPERSTATE,
                    zip: shipment.SHIPPERZIP
                },
                date: results.shippedAt,
                description: 'Picked Up'
            });
        }

        return results;
    };
}

module.exports = ABFFreight;
