const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickedUpStatuses = [
    { City: 'DALLAS', Date: '01/06/2026', Description: 'Picked Up in DALLAS, TX', State: 'TX', StatusCode: 'PKP', Time: '01:55:25 PM', ZipCode: '75201' },
    { City: 'GARLAND', Date: '01/06/2026', Description: 'Arrived at origin terminal', State: 'TX', StatusCode: 'ARP', Time: '05:45:36 PM', ZipCode: '75042' }
];

const deliveredStatuses = [
    ...pickedUpStatuses,
    { City: 'COLUMBUS', Date: '01/08/2026', Description: 'Delivered', State: 'OH', StatusCode: 'DEL', Time: '01:05:58 PM', ZipCode: '43215' }
];

function mockFetch(t, body, status) {
    return t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ Errors: [], Messages: [], Shipments: null, ...body }, { status: status || 200 })));
}

test('R+L Carriers', async (t) => {
    const bloodhound = new Bloodhound({
        defaultTimezone: 'America/Chicago',
        rlCarriers: {
            apiKey: 'mocked'
        }
    });

    await t.test('should map a delivered shipment, newest event first', async (t) => {
        const fetch = mockFetch(t, { Shipments: [{ DeliveryDate: { Date: '01/08/2026', Time: '13:05:58 PM' }, ShortStatus: 'Delivered', StatusHistory: deliveredStatuses }] });
        const actual = await bloodhound.track('AB1234567', 'R+L Carriers');

        assert.strictEqual(fetch.mock.calls[0].arguments[0], 'https://api.rlc.com/ShipmentTracing?request.traceNumbers=AB1234567&request.traceType=PRO');

        assert.strictEqual(actual.carrier, 'R+L Carriers');
        assert.strictEqual(actual.url, 'https://www.rlcarriers.com/freight/shipping/shipment-tracing?pro=AB1234567&docType=PRO&source=web');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T19:05:58.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T19:55:25.000Z'));
        assert.deepStrictEqual(actual.events.map(event => event.description), ['Delivered', 'Arrived at origin terminal', 'Picked Up in DALLAS, TX']);

        assert.deepStrictEqual(actual.events[0], {
            address: { city: 'COLUMBUS', state: 'OH', zip: '43215' },
            date: new Date('2026-01-08T19:05:58.000Z'),
            description: 'Delivered'
        });
    });

    await t.test('should not set deliveredAt before the delivery', async (t) => {
        mockFetch(t, { Shipments: [{ DeliveryDate: null, ShortStatus: 'In Transit', StatusHistory: pickedUpStatuses }] });
        const actual = await bloodhound.track('AB1234567', 'R+L Carriers');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T19:55:25.000Z'));
    });

    await t.test('should reject a date in an unknown format', async (t) => {
        mockFetch(t, { Shipments: [{ DeliveryDate: { Date: '01/08/2026', Time: '' }, ShortStatus: 'Delivered', StatusHistory: deliveredStatuses }] });

        await assert.rejects(bloodhound.track('AB1234567', 'R+L Carriers'), { message: 'R+L Carriers date "01/08/2026 " is not in a known format' });
    });

    await t.test('should return empty events for an unknown tracking number', async (t) => {
        mockFetch(t, { Messages: ['All pro numbers passed in were invalid'] });
        const actual = await bloodhound.track('AB1234567', 'R+L Carriers');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should reject an error on a 200 response', async (t) => {
        mockFetch(t, { Errors: [{ ErrorMessage: 'Mocked error' }] });

        await assert.rejects(bloodhound.track('AB1234567', 'R+L Carriers'), { message: 'Mocked error' });
    });

    await t.test('should reject any other error', async (t) => {
        mockFetch(t, {}, 500);

        await assert.rejects(bloodhound.track('AB1234567', 'R+L Carriers'), { message: '500 Internal Server Error', name: 'HttpError' });
    });
});
