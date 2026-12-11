const assert = require('node:assert');
const test = require('node:test');

const Averitt = require('../../carriers/averitt');
const Bloodhound = require('../../index');

// Trimmed from Averitt's tracking page for a delivered PRO
const deliveredPage = `
<div class="ae-tracking-results--status-container ae-section--col">
    <h6 class="ae-h6--compressed">Status</h6>
    <p class="h1">
                    Delivered</p>
</div>
<div class="ae-section--col" id="pickup-information">
    <ul class="ae-result-list--stripped">
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Origin Point:</span>
            <span class="ae-result-list--item-val">
                MCKINNEY,
                TX</span>
        </li>
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Pickup Date / Time:</span>
            <span class="ae-result-list--item-val">01/06/2026 3:45 PM</span>
        </li>
    </ul>
</div>
<div class="ae-section--col" id="delivery-information">
    <ul class="ae-result-list--stripped">
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Date:</span>
            <span class="ae-result-list--item-val">01/08/2026</span>
        </li>
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Time:</span>
            <span class="ae-result-list--item-val">11:54 AM</span>
        </li>
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Delivery Point:</span>
            <span class="ae-result-list--item-val">
                AUGUSTA,
                GA</span>
        </li>
    </ul>
</div>
<div class="ae-section--col" id="appointment-information">
    <ul class="ae-result-list--stripped">
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Delivery Date:</span>
            <span class="ae-result-list--item-val">-</span>
        </li>
        <li class="ae-result-list--item">
            <span class="ae-result-list--item-label">Delivery Time:</span>
            <span class="ae-result-list--item-val">-</span>
        </li>
    </ul>
</div>`;

const inTransitPage = deliveredPage
    .replace('Delivered</p>', 'Processing at Delivery Facility</p>')
    .replace('01/08/2026', '-')
    .replace('11:54 AM', '-');

const invalidPage = `
<div class="ae-message--warning">
    <p>The Following Entries Are Invalid:</p>
    <ul class="ae-bullet">
        <li>0000000000</li>
    </ul>
</div>`;

function htmlResponse(body, status) {
    return Promise.resolve(new Response(body, {
        headers: { 'content-type': 'text/html' },
        status: status || 200
    }));
}

test('Averitt', { timeout: 30000 }, async (t) => {
    await t.test('averitt.track', { concurrency: true }, async (t) => {
        const bloodhound = new Bloodhound();

        await t.test('should return tracking information for a delivered shipment', async () => {
            const actual = await bloodhound.track('0877093941', 'Averitt');

            assert.strictEqual(actual.carrier, 'Averitt');
            assert.strictEqual(actual.events.length, 2);
            assert(actual.url.includes('0877093941'));
            assert(actual.shippedAt instanceof Date);
            assert(actual.deliveredAt instanceof Date);
            assert(actual.shippedAt <= actual.deliveredAt);

            actual.events.forEach(event => {
                assert(event.address.city);
                assert(event.address.state);
                assert(event.date instanceof Date);
                assert(!isNaN(event.date));
            });
        });

        await t.test('should return empty events for an unknown PRO', async () => {
            const actual = await bloodhound.track('0000000000', 'averitt');

            assert.strictEqual(actual.carrier, 'Averitt');
            assert.strictEqual(actual.events.length, 0);
            assert.strictEqual(actual.shippedAt, undefined);
            assert.strictEqual(actual.deliveredAt, undefined);
        });
    });

    await t.test('averitt.track with a mocked response', async (t) => {
        await t.test('should map a delivered shipment in defaultTimezone, newest event first', async (t) => {
            t.mock.method(globalThis, 'fetch', () => htmlResponse(deliveredPage));

            const actual = await new Bloodhound({ defaultTimezone: 'America/Chicago' }).track('0123456789', 'averitt');

            assert.deepStrictEqual(actual.events, [{
                address: { city: 'AUGUSTA', state: 'GA' },
                date: new Date('2026-01-08T17:54:00.000Z'),
                description: 'Delivered'
            }, {
                address: { city: 'MCKINNEY', state: 'TX' },
                date: new Date('2026-01-06T21:45:00.000Z'),
                description: 'Picked Up'
            }]);
            assert.strictEqual(actual.shippedAt.toISOString(), '2026-01-06T21:45:00.000Z');
            assert.strictEqual(actual.deliveredAt.toISOString(), '2026-01-08T17:54:00.000Z');
        });

        await t.test('should add back the leading zero of a 9-digit PRO', async (t) => {
            const fetchMock = t.mock.method(globalThis, 'fetch', () => htmlResponse(deliveredPage));

            const actual = await new Bloodhound().track('123456789', 'Averitt Express');

            assert(fetchMock.mock.calls[0].arguments[0].endsWith('trackPro=0123456789'));
            assert(actual.url.endsWith('trackPro=0123456789'));
        });

        await t.test('should leave deliveredAt unset until Averitt shows a delivery date', async (t) => {
            t.mock.method(globalThis, 'fetch', () => htmlResponse(inTransitPage));

            const actual = await new Averitt({ defaultTimezone: 'America/Chicago' }).track('0123456789');

            assert.deepStrictEqual(actual.events.map(event => event.description), ['Picked Up']);
            assert.strictEqual(actual.shippedAt.toISOString(), '2026-01-06T21:45:00.000Z');
            assert.strictEqual(actual.deliveredAt, undefined);
        });

        await t.test('should return empty events when Averitt lists the PRO as invalid', async (t) => {
            t.mock.method(globalThis, 'fetch', () => htmlResponse(invalidPage));

            const actual = await new Averitt({ defaultTimezone: 'America/Chicago' }).track('0000000000');

            assert.strictEqual(actual.events.length, 0);
        });

        await t.test('should reject a page with no shipment status', async (t) => {
            t.mock.method(globalThis, 'fetch', () => htmlResponse('<html></html>'));

            await assert.rejects(() => new Averitt({ defaultTimezone: 'America/Chicago' }).track('0123456789'), { message: 'Averitt tracking page has no shipment status' });
        });

        await t.test('should not retry a 4xx', async (t) => {
            const fetchMock = t.mock.method(globalThis, 'fetch', () => htmlResponse('', 403));

            await assert.rejects(() => new Averitt({ defaultTimezone: 'America/Chicago' }).track('0123456789'), (err) => {
                assert.strictEqual(err.cause.status, 403);

                return true;
            });

            assert.strictEqual(fetchMock.mock.calls.length, 1);
        });

        await t.test('should retry a 5xx', async (t) => {
            const fetchMock = t.mock.method(globalThis, 'fetch', () => htmlResponse('', 502));

            await assert.rejects(() => new Averitt({ defaultTimezone: 'America/Chicago' }).track('0123456789'), (err) => {
                assert.strictEqual(err.cause.status, 502);

                return true;
            });

            // async.retry's default of 5 attempts
            assert.strictEqual(fetchMock.mock.calls.length, 5);
        });
    });
});
