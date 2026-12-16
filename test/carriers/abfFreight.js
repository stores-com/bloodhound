const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickup = '<PICKUP>2026-01-06</PICKUP><PICKUPTIME>1:55 PM</PICKUPTIME><SHIPPERCITY>DALLAS</SHIPPERCITY><SHIPPERSTATE>TX</SHIPPERSTATE><SHIPPERZIP>75201</SHIPPERZIP><CONSIGNEECITY>COLUMBUS</CONSIGNEECITY><CONSIGNEESTATE>OH</CONSIGNEESTATE><CONSIGNEEZIP>43215</CONSIGNEEZIP>';

function mockFetch(t, xml, status) {
    return t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(`<ABF>${xml}</ABF>`, { status: status || 200 })));
}

test('ABF Freight', async (t) => {
    const bloodhound = new Bloodhound({
        abfFreight: {
            apiKey: 'mocked'
        },
        defaultTimezone: 'America/Chicago'
    });

    await t.test('should map a delivered shipment, newest event first', async (t) => {
        const fetch = mockFetch(t, `<SHIPMENTS><SHIPMENT>${pickup}<SHORTSTATUS2 REPLACES="SHORTSTATUS">Delivered</SHORTSTATUS2><DELIVERYDATE>01/08/2026</DELIVERYDATE><DELIVERYTIME>1:05 PM</DELIVERYTIME></SHIPMENT></SHIPMENTS>`);
        const actual = await bloodhound.track('012345678', 'ABF Freight Systems');

        assert.strictEqual(fetch.mock.calls[0].arguments[1].body.get('RefNum'), '012345678');
        assert.strictEqual(fetch.mock.calls[0].arguments[1].body.get('RefType'), 'A');

        assert.strictEqual(actual.carrier, 'ABF Freight');
        assert.strictEqual(actual.url, 'https://view.arcb.com/nlo/tools/tracking/012345678');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T19:05:00.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T19:55:00.000Z'));

        assert.deepStrictEqual(actual.events, [{
            address: { city: 'COLUMBUS', state: 'OH', zip: '43215' },
            date: new Date('2026-01-08T19:05:00.000Z'),
            description: 'Delivered'
        }, {
            address: { city: 'DALLAS', state: 'TX', zip: '75201' },
            date: new Date('2026-01-06T19:55:00.000Z'),
            description: 'Picked Up'
        }]);
    });

    await t.test('should not set deliveredAt before the delivery', async (t) => {
        mockFetch(t, `<SHIPMENTS><SHIPMENT>${pickup}<SHORTSTATUS2>Out For Delivery</SHORTSTATUS2><DELIVERYDATE /><DELIVERYTIME /></SHIPMENT></SHIPMENTS>`);
        const actual = await bloodhound.track('012345678', 'ABF Freight');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.events.length, 1);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T19:55:00.000Z'));
    });

    await t.test('should not set shippedAt before the pickup', async (t) => {
        mockFetch(t, '<SHIPMENTS><SHIPMENT><PICKUP /><PICKUPTIME /><SHORTSTATUS2 /></SHIPMENT></SHIPMENTS>');
        const actual = await bloodhound.track('012345678', 'ABF Freight');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should reject a date in an unknown format', async (t) => {
        mockFetch(t, '<SHIPMENTS><SHIPMENT><PICKUP>6 January</PICKUP><PICKUPTIME>1:55 PM</PICKUPTIME></SHIPMENT></SHIPMENTS>');

        await assert.rejects(bloodhound.track('012345678', 'ABF Freight'), { message: 'ABF Freight date "6 January 1:55 PM" is not in a known format' });
    });

    await t.test('should return empty events for an unknown tracking number', async (t) => {
        mockFetch(t, '<ERRORS><ERRORCODE>5</ERRORCODE><ERRORMESSAGE>Reference number "012345678" was not found.</ERRORMESSAGE></ERRORS>');
        const actual = await bloodhound.track('012345678', 'ABF Freight');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should reject any other error', async (t) => {
        mockFetch(t, '', 504);

        await assert.rejects(bloodhound.track('012345678', 'ABF Freight'), { message: '504 Gateway Timeout', name: 'HttpError' });
    });
});
