const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickedUpDay = {
    Date: 'Tuesday, 06 January 2026',
    HistoryItems: [
        { CityState: 'DALLAS, TX', StatusMessage: 'Arrived Original Service Center', Time: '06:29:37 PM' },
        { CityState: 'DALLAS, TX', StatusMessage: 'Picked Up', Time: '02:30:29 PM' }
    ]
};

const deliveredDay = {
    Date: 'Thursday, 08 January 2026',
    HistoryItems: [
        { CityState: 'COLUMBUS, OH', StatusMessage: 'Delivered', Time: '11:13:54 AM' },
        { CityState: 'COLUMBUS, OH', StatusMessage: 'Out For Delivery', Time: '09:41:58 AM' }
    ]
};

// Answers the shipment request, then the history request with the specified days
function mockFetch(t, days, shipment) {
    return t.mock.method(globalThis, 'fetch', (url) => {
        if (url.endsWith('/GetTraceLegStatus')) {
            return Promise.resolve(Response.json({ d: { ServerResponseFailed: false, ShipmentInfo: [{ IsDelivered: false, ProNumKey: 42, ...shipment }] } }));
        }

        return Promise.resolve(Response.json({ d: { TrackingHistories: days } }));
    });
}

test('Central Transport', async (t) => {
    const bloodhound = new Bloodhound({ defaultTimezone: 'America/Chicago' });

    await t.test('should map a delivered shipment in defaultTimezone, newest event first', async (t) => {
        const fetchMock = mockFetch(t, [deliveredDay, pickedUpDay], { IsDelivered: true, StatusDate: '1/8/2026 11:14 AM' });
        const actual = await bloodhound.track('123-456789', 'Central Transport');

        assert.deepStrictEqual(JSON.parse(fetchMock.mock.calls[0].arguments[1].body), { data: { items: [{ id: 0, number: '123456789' }], type: '1', typeName: 'PRO' } });
        assert.deepStrictEqual(JSON.parse(fetchMock.mock.calls[1].arguments[1].body), { pro: '123456789', proNumKey: 42 });
        assert.strictEqual(actual.carrier, 'Central Transport');
        assert.strictEqual(actual.url, 'https://www.centraltransport.com/tools/track-shipment');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T17:14:00.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:29.000Z'));
        assert.deepStrictEqual(actual.events.map(event => event.description), ['Delivered', 'Out For Delivery', 'Arrived Original Service Center', 'Picked Up']);
        assert.deepStrictEqual(actual.events[0], {
            address: { city: 'COLUMBUS', state: 'OH' },
            date: new Date('2026-01-08T17:13:54.000Z'),
            description: 'Delivered'
        });
    });

    await t.test('should set deliveredAt when the history leaves out the delivery', async (t) => {
        mockFetch(t, [pickedUpDay], { IsDelivered: true, StatusDate: '1/8/2026 11:14 AM' });
        const actual = await bloodhound.track('123456789', 'Central Transport');

        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T17:14:00.000Z'));
    });

    await t.test('should leave deliveredAt unset until the shipment is delivered', async (t) => {
        mockFetch(t, [pickedUpDay]);
        const actual = await bloodhound.track('123456789', 'Central Transport');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:29.000Z'));
    });

    await t.test('should return empty events for an unknown tracking number', async (t) => {
        const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ d: { ServerResponseFailed: true, ShipmentInfo: [] } })));
        const actual = await bloodhound.track('123456789', 'Central Transport');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
        assert.strictEqual(fetchMock.mock.calls.length, 1);
    });

    await t.test('should reject a page that is not tracking data', async (t) => {
        t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('<html></html>')));

        await assert.rejects(bloodhound.track('123456789', 'Central Transport'), SyntaxError);
    });

    await t.test('should not retry a 4xx', async (t) => {
        const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('', { status: 403 })));

        await assert.rejects(bloodhound.track('123456789', 'Central Transport'), err => err.cause.status === 403);
        assert.strictEqual(fetchMock.mock.calls.length, 1);
    });

    await t.test('should retry a 5xx', async (t) => {
        const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('', { status: 500 })));

        await assert.rejects(bloodhound.track('123456789', 'Central Transport'), err => err.cause.status === 500);
        assert.strictEqual(fetchMock.mock.calls.length, 5);
    });
});
