const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickup = {
    id: 'Pickup',
    statusHistory: [{ conciseStatus: 'Departed Pickup Location', expandedStatus: 'Pickup Location Serviced', referenceDate: '2026-01-06', referenceTime: '14:30:47-06:00' }]
};

const terminal = {
    id: '999',
    location: { address: { city: 'Dallas', postalCode: '75212', state: 'TX' } },
    statusHistory: [
        { conciseStatus: 'In Transit', expandedStatus: 'Loaded at Estes facility at Dallas, TX (999)', referenceDate: '2026-01-06', referenceTime: '18:36:27-06:00' },
        { conciseStatus: 'In Transit', expandedStatus: 'Departed Estes facility at Dallas, TX (999)', referenceDate: '2026-01-06', referenceTime: '20:15:49-06:00' }
    ]
};

const delivery = {
    id: 'Delivery',
    statusHistory: [
        { conciseStatus: 'Out for Delivery', expandedStatus: 'Out for Delivery', referenceDate: '2026-01-08', referenceTime: '09:03:53-05:00' },
        { conciseStatus: 'Delivered', expandedStatus: 'Delivery Completed - OK', referenceDate: '2026-01-08', referenceTime: '11:13:59-05:00' }
    ]
};

function mockFetch(t, movementHistory) {
    return t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({
        data: [{
            consigneeParty: { address: { city: 'COLUMBUS', postalCode: '43215', state: 'OH' } },
            movementHistory: movementHistory,
            shipperParty: { address: { city: 'DALLAS', postalCode: '75201', state: 'TX' } }
        }]
    })));
}

test('Estes', async (t) => {
    const bloodhound = new Bloodhound();

    await t.test('should map a delivered shipment, newest event first', async (t) => {
        const fetchMock = mockFetch(t, [pickup, terminal, delivery]);
        const actual = await bloodhound.track('123-4567890', 'Estes Express');

        assert.strictEqual(fetchMock.mock.calls[0].arguments[0], 'https://myestes-api.estes-express.com/shipmenttracking/history?pro=1234567890');
        assert.strictEqual(actual.carrier, 'Estes Express');
        assert.strictEqual(actual.url, 'https://www.estes-express.com/myestes/shipment-tracking/?type=PRO&query=1234567890');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T16:13:59.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:47.000Z'));
        assert.deepStrictEqual(actual.events, [{
            address: { city: 'COLUMBUS', state: 'OH', zip: '43215' },
            date: new Date('2026-01-08T16:13:59.000Z'),
            description: 'Delivery Completed - OK'
        }, {
            address: { city: 'COLUMBUS', state: 'OH', zip: '43215' },
            date: new Date('2026-01-08T14:03:53.000Z'),
            description: 'Out for Delivery'
        }, {
            address: { city: 'Dallas', state: 'TX', zip: '75212' },
            date: new Date('2026-01-07T02:15:49.000Z'),
            description: 'Departed Estes facility at Dallas, TX (999)'
        }, {
            address: { city: 'Dallas', state: 'TX', zip: '75212' },
            date: new Date('2026-01-07T00:36:27.000Z'),
            description: 'Loaded at Estes facility at Dallas, TX (999)'
        }, {
            address: { city: 'DALLAS', state: 'TX', zip: '75201' },
            date: new Date('2026-01-06T20:30:47.000Z'),
            description: 'Pickup Location Serviced'
        }]);
    });

    await t.test('should leave deliveredAt unset until the shipment is delivered', async (t) => {
        mockFetch(t, [pickup, terminal]);
        const actual = await bloodhound.track('1234567890', 'Estes');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:47.000Z'));
    });

    await t.test('should return empty events for an unknown tracking number', async (t) => {
        const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ data: [], error: { code: 50010, message: 'Not found.' } }, { status: 404 })));
        const actual = await bloodhound.track('1234567890', 'Estes');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
        assert.strictEqual(fetchMock.mock.calls.length, 1);
    });

    await t.test('should reject a page that is not tracking data', async (t) => {
        t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('<html></html>')));

        await assert.rejects(bloodhound.track('1234567890', 'Estes'), SyntaxError);
    });

    await t.test('should not retry a 4xx', async (t) => {
        const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({}, { status: 400 })));

        await assert.rejects(bloodhound.track('123', 'Estes'), err => err.cause.status === 400);
        assert.strictEqual(fetchMock.mock.calls.length, 1);
    });

    await t.test('should retry a 5xx', async (t) => {
        const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({}, { status: 500 })));

        await assert.rejects(bloodhound.track('1234567890', 'Estes'), err => err.cause.status === 500);
        assert.strictEqual(fetchMock.mock.calls.length, 5);
    });
});
