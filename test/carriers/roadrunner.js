const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickedUpComments = [
    { ActivityCode: null, StatusComment: '01/05/2026 09:15 AM Pickup Request Received.', StatusDateTime: '2026-01-05T09:15:00' },
    { ActivityCode: 'PU', StatusComment: '01/06/2026 02:30 PM Shipment was picked up', StatusDateTime: '2026-01-06T14:30:00' },
    { ActivityCode: 'DSP', StatusComment: '01/07/2026 01:41 AM Trailer dispatched from Dallas terminal to Columbus terminal.', StatusDateTime: '2026-01-07T01:41:00' },
    { ActivityCode: 'DUE', StatusComment: '01/09/2026 11:17 PM Calculated Due Date based on PU date', StatusDateTime: '2026-01-09T23:17:00' }
];

function deliveredComments(code) {
    return [...pickedUpComments, { ActivityCode: code, StatusComment: '01/08/2026 11:13 AM Shipment delivered to consignee', StatusDateTime: '2026-01-08T11:13:00' }];
}

function mockFetch(t, comments) {
    return t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({
        SearchResults: [{
            Shipment: {
                Comments: comments,
                Consignee: { City: 'COLUMBUS', PostalCode: '43215', State: 'OH' },
                Origin: { City: 'DALLAS', PostalCode: '75201', State: 'TX' }
            }
        }]
    })));
}

test('Roadrunner', { timeout: 30000 }, async (t) => {
    const bloodhound = new Bloodhound({ defaultTimezone: 'America/Chicago' });

    await t.test('should return empty events for an unknown tracking number', async () => {
        const actual = await bloodhound.track('999999999', 'Roadrunner');

        assert.strictEqual(actual.carrier, 'Roadrunner Freight');
        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('roadrunner.track with a mocked response', async (t) => {
        await t.test('should map a delivered shipment in defaultTimezone, newest event first', async (t) => {
            const fetchMock = mockFetch(t, deliveredComments('DEL'));
            const actual = await bloodhound.track('12345678-9', 'Roadrunner Freight');

            assert.strictEqual(fetchMock.mock.calls[0].arguments[0], 'https://webservices.rrts.com/TrackWebApi/api/values/123456789');
            assert.strictEqual(actual.url, 'https://tools.rrts.com/LTLTrack/?searchValues=123456789');
            assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T17:13:00.000Z'));
            assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:00.000Z'));
            assert.deepStrictEqual(actual.events, [{
                address: { city: 'COLUMBUS', state: 'OH', zip: '43215' },
                date: new Date('2026-01-08T17:13:00.000Z'),
                description: 'Shipment delivered to consignee'
            }, {
                address: { city: undefined, state: undefined, zip: undefined },
                date: new Date('2026-01-07T07:41:00.000Z'),
                description: 'Trailer dispatched from Dallas terminal to Columbus terminal.'
            }, {
                address: { city: 'DALLAS', state: 'TX', zip: '75201' },
                date: new Date('2026-01-06T20:30:00.000Z'),
                description: 'Shipment was picked up'
            }, {
                address: { city: undefined, state: undefined, zip: undefined },
                date: new Date('2026-01-05T15:15:00.000Z'),
                description: 'Pickup Request Received.'
            }]);
        });

        await t.test('should set deliveredAt from a DES comment', async (t) => {
            mockFetch(t, deliveredComments('DES'));
            const actual = await bloodhound.track('123456789', 'Roadrunner');

            assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T17:13:00.000Z'));
            assert.strictEqual(actual.events[0].address.city, 'COLUMBUS');
        });

        await t.test('should leave deliveredAt unset until the shipment is delivered', async (t) => {
            mockFetch(t, pickedUpComments);
            const actual = await bloodhound.track('123456789', 'Roadrunner');

            assert.strictEqual(actual.deliveredAt, undefined);
            assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:00.000Z'));
        });

        await t.test('should leave shippedAt unset until the shipment is picked up', async (t) => {
            mockFetch(t, pickedUpComments.slice(0, 1));
            const actual = await bloodhound.track('123456789', 'Roadrunner');

            assert.strictEqual(actual.events.length, 1);
            assert.strictEqual(actual.shippedAt, undefined);
        });

        await t.test('should not retry a 4xx', async (t) => {
            const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('', { status: 403 })));

            await assert.rejects(bloodhound.track('123456789', 'Roadrunner'), err => err.cause.status === 403);
            assert.strictEqual(fetchMock.mock.calls.length, 1);
        });

        await t.test('should retry a 5xx', async (t) => {
            const fetchMock = t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('', { status: 500 })));

            await assert.rejects(bloodhound.track('123456789', 'Roadrunner'), err => err.cause.status === 500);
            assert.strictEqual(fetchMock.mock.calls.length, 5);
        });
    });
});
