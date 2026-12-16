const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickedUpScans = [
    { city: 'GARLAND', dateTime: '2026-01-06T17:45:36.000-05:00', desc: 'Arrived at Origin Service Center', state: 'TX', status: 'In Transit', zipCode: '75042' },
    { city: 'DALLAS', dateTime: '2026-01-06T13:55:25.000-05:00', desc: '', state: 'TX', status: 'Pickup Completed', zipCode: '75201' },
    { city: 'GARLAND', dateTime: '2026-01-05T15:50:33.000-05:00', desc: 'Pickup Requested', state: 'TX', status: 'Pickup Requested', zipCode: '75042' }
];

const deliveredScans = [
    { dateTime: '2026-01-09T04:31:07.000-05:00', status: 'Delivery Confirmed' },
    { city: 'COLUMBUS', dateTime: '2026-01-08T13:05:58.000-05:00', state: 'OH', status: 'Delivered', zipCode: '43215' },
    ...pickedUpScans
];

// Answers the token request, then the tracking request with the specified body
function mockFetch(t, body, status) {
    return t.mock.method(globalThis, 'fetch', (url) => {
        if (url.endsWith('/auth/v1.0/token')) {
            return Promise.resolve(Response.json({ expiration: Math.floor(Date.now() / 1000) + 3600, sessionToken: 'mock-token' }));
        }

        return Promise.resolve(Response.json(body, { status: status || 200 }));
    });
}

test('Old Dominion', async (t) => {
    const bloodhound = new Bloodhound({
        oldDominion: {
            password: 'password',
            username: 'mocked'
        }
    });

    await t.test('should map a delivered shipment, newest event first', async (t) => {
        const fetch = mockFetch(t, { ok: true, traceInfo: [{ trackTraceDetail: deliveredScans }] });
        const actual = await bloodhound.track('12345678901', 'Old Dominion');

        assert.deepStrictEqual(JSON.parse(fetch.mock.calls.at(-1).arguments[1].body), { referenceNumber: '12345678901', referenceType: 'PRO' });

        assert.strictEqual(actual.carrier, 'Old Dominion');
        assert.strictEqual(actual.url, 'https://www.odfl.com/us/en/tools/trace-track-ltl-freight.html?proNumbers=12345678901');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T18:05:58.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T18:55:25.000Z'));
        assert.deepStrictEqual(actual.events.map(event => event.description), ['Delivery Confirmed', 'Delivered', 'Arrived at Origin Service Center', 'Pickup Completed', 'Pickup Requested']);

        assert.deepStrictEqual(actual.events[1], {
            address: { city: 'COLUMBUS', state: 'OH', zip: '43215' },
            date: new Date('2026-01-08T18:05:58.000Z'),
            description: 'Delivered'
        });
    });

    await t.test('should not set deliveredAt before the delivery', async (t) => {
        mockFetch(t, { ok: true, traceInfo: [{ trackTraceDetail: pickedUpScans }] });
        const actual = await bloodhound.track('12345678901', 'Old Dominion');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T18:55:25.000Z'));
    });

    await t.test('should not set shippedAt before the pickup', async (t) => {
        mockFetch(t, { ok: true, traceInfo: [{ trackTraceDetail: pickedUpScans.slice(2) }] });
        const actual = await bloodhound.track('12345678901', 'Old Dominion');

        assert.strictEqual(actual.events.length, 1);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should return empty events for an unknown tracking number', async (t) => {
        mockFetch(t, { errors: [{ errorCode: 404, message: 'Records Not Found for Pro: 12345678901' }], ok: false });
        const actual = await bloodhound.track('12345678901', 'Old Dominion');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should reject any other error', async (t) => {
        mockFetch(t, {}, 500);

        await assert.rejects(bloodhound.track('12345678901', 'Old Dominion'), { message: '500 Internal Server Error', name: 'HttpError' });
    });
});
