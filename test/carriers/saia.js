const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

const pickup = '<HistoryItem><ActivityDateTime>2026-01-06 13:55:00</ActivityDateTime><Activity>Pickup from Customer</Activity><City>DALLAS</City><State>TX</State></HistoryItem>';

const history = `<HistoryItem><ActivityDateTime>2026-01-08 13:20:00</ActivityDateTime><Activity>Delivered</Activity><City>COLUMBUS</City><State>OH</State></HistoryItem>
    <HistoryItem><ActivityDateTime>2026-01-08 13:05:00</ActivityDateTime><Activity>Arrived at Delivery Location</Activity><City>COLUMBUS</City><State>OH</State></HistoryItem>
    ${pickup}`;

function mockFetch(t, result, status) {
    return t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetByProNumberResponse><GetByProNumberResult>${result}</GetByProNumberResult></GetByProNumberResponse></soap:Body></soap:Envelope>`, { status: status || 200 })));
}

test('Saia', async (t) => {
    const bloodhound = new Bloodhound({
        defaultTimezone: 'America/Chicago',
        saia: {
            password: 'password',
            userId: 'mocked'
        }
    });

    await t.test('should map a delivered shipment, newest event first', async (t) => {
        const fetch = mockFetch(t, `<CurrentStatus>Delivered</CurrentStatus><DeliveryDateTime>2026-01-08 13:05:00</DeliveryDateTime><PickupDateTime>2026-01-06 13:55:00</PickupDateTime><History>${history}</History>`);
        const actual = await bloodhound.track('12345678901-2', 'Saia LTL Freight');

        assert.match(fetch.mock.calls[0].arguments[1].body, /<ProNumber>123456789012<\/ProNumber>/);

        assert.strictEqual(actual.carrier, 'Saia');
        assert.strictEqual(actual.url, 'https://www.saia.com/track/details;pro=123456789012');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T19:05:00.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T19:55:00.000Z'));
        assert.deepStrictEqual(actual.events.map(event => event.description), ['Delivered', 'Arrived at Delivery Location', 'Pickup from Customer']);

        assert.deepStrictEqual(actual.events[0], {
            address: { city: 'COLUMBUS', state: 'OH' },
            date: new Date('2026-01-08T19:20:00.000Z'),
            description: 'Delivered'
        });
    });

    await t.test('should not set deliveredAt when a partner carrier has the shipment', async (t) => {
        mockFetch(t, `<CurrentStatus>Delivered to Partner</CurrentStatus><DeliveryDateTime /><PickupDateTime>2026-01-06 13:55:00</PickupDateTime><History>${pickup}</History>`);
        const actual = await bloodhound.track('12345678901', 'Saia');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.events.length, 1);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T19:55:00.000Z'));
    });

    await t.test('should not set shippedAt before the pickup', async (t) => {
        mockFetch(t, '<CurrentStatus /><DeliveryDateTime /><PickupDateTime /><History />');
        const actual = await bloodhound.track('12345678901', 'Saia');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should reject a date in an unknown format', async (t) => {
        mockFetch(t, '<CurrentStatus>Delivered</CurrentStatus><DeliveryDateTime /><PickupDateTime /><History />');

        await assert.rejects(bloodhound.track('12345678901', 'Saia'), { message: 'Date "" is not in a known format' });
    });

    await t.test('should return empty events for an unknown tracking number', async (t) => {
        mockFetch(t, '<Code>DNF</Code><Element>ProNumber</Element><Fault>C</Fault><Message>Pro Number not found</Message>');
        const actual = await bloodhound.track('12345678901', 'Saia');

        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.deliveredAt, undefined);
        assert.strictEqual(actual.shippedAt, undefined);
    });

    await t.test('should reject any other error', async (t) => {
        mockFetch(t, '<Code>MRE</Code><Element>UserID</Element><Fault>C</Fault><Message>UserID is required</Message>');

        await assert.rejects(bloodhound.track('12345678901', 'Saia'), { message: 'UserID is required', name: 'HttpError' });
    });
});
