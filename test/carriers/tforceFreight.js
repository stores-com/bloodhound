const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');
const TForceFreight = require('../../carriers/tforceFreight');

const formPage = '<input name="&#x5F;&#x5F;RequestVerificationToken" type="hidden" value="abc&#x2D;123" />';

function card(trackingNumber, rows) {
    return `
<div class="card trackingResultCard">
    <span class="pull-left" style="width:35%;text-align:left">${trackingNumber} </span>
    <table class="table">
        <thead>
            <tr>
                <th scope="col">Location</th>
                <th scope="col">Date</th>
                <th scope="col">Time</th>
                <th scope="col">Activity</th>
                <th scope="col">Trailer</th>
            </tr>
        </thead>
        <tbody>${rows}</tbody>
    </table>
</div>`;
}

const pickedUpRows = `
<tr >
    <td>Dallas&#x2C;&#x20;TX </td>
    <td>01&#x2F;07&#x2F;2026 </td>
    <td>01&#x3A;41&#x20;AM </td>
    <td>DEPARTURE </td>
    <td>123456 UPGF</td>
</tr>
<tr >
    <td>Dallas&#x2C;&#x20;TX </td>
    <td>01&#x2F;06&#x2F;2026 </td>
    <td>04&#x3A;50&#x20;PM </td>
    <td>SHIPMENT&#x20;HAS&#x20;BEEN&#x20;PICKED&#x2D;UP&#x2E; </td>
    <td>123456 UPGF</td>
</tr>`;

const deliveredRows = `
<tr >
    <td>Columbus&#x2C;&#x20;OH </td>
    <td>01&#x2F;08&#x2F;2026 </td>
    <td>11&#x3A;13&#x20;AM </td>
    <td>SHIPMENT&#x20;HAS&#x20;BEEN&#x20;DELIVERED&#x20;TO&#x20;THE&#x20;CONSIGNEE&#x2E; </td>
    <td>654321 UPGF</td>
</tr>${pickedUpRows}`;

// Serves the form page to a GET and the specified page to the form's POST
function mockPage(t, body, status) {
    return t.mock.method(globalThis, 'fetch', (url, options) => {
        if (options.method !== 'POST') {
            return Promise.resolve(new Response(formPage, {
                headers: [['set-cookie', 'a=1; path=/'], ['set-cookie', 'b=2; path=/; HttpOnly']]
            }));
        }

        return Promise.resolve(new Response(body, { status: status || 200 }));
    });
}

test('TForce Freight', { timeout: 30000 }, async (t) => {
    await t.test('should return empty events for an unknown tracking number', async () => {
        // One of the test numbers in TForce Freight's Tracking API manual, which its production page doesn't know
        const actual = await new Bloodhound().track('206511653', 'TForce Freight');

        assert.strictEqual(actual.carrier, 'TForce Freight');
        assert.strictEqual(actual.events.length, 0);
        assert.strictEqual(actual.shippedAt, undefined);
        assert.strictEqual(actual.deliveredAt, undefined);
    });

    await t.test('tforceFreight.track with a mocked response', async (t) => {
        await t.test('should map a delivered shipment in defaultTimezone, newest event first', async (t) => {
            mockPage(t, card('123456789', deliveredRows));

            const actual = await new Bloodhound({ defaultTimezone: 'America/Chicago' }).track('123456789', 'TForce Freight');

            assert.deepStrictEqual(actual.events, [{
                address: { city: 'Columbus', state: 'OH' },
                date: new Date('2026-01-08T17:13:00.000Z'),
                description: 'SHIPMENT HAS BEEN DELIVERED TO THE CONSIGNEE.'
            }, {
                address: { city: 'Dallas', state: 'TX' },
                date: new Date('2026-01-07T07:41:00.000Z'),
                description: 'DEPARTURE'
            }, {
                address: { city: 'Dallas', state: 'TX' },
                date: new Date('2026-01-06T22:50:00.000Z'),
                description: 'SHIPMENT HAS BEEN PICKED-UP.'
            }]);
            assert.strictEqual(actual.deliveredAt.toISOString(), '2026-01-08T17:13:00.000Z');
            assert.strictEqual(actual.shippedAt.toISOString(), '2026-01-06T22:50:00.000Z');
            assert.strictEqual(actual.url, 'https://www.tforcefreight.com/ltl/apps/Tracking?proNumbers=123456789');
        });

        await t.test('should submit the form with the token and cookies from the page', async (t) => {
            const fetchMock = mockPage(t, card('123456789', deliveredRows));

            await new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('123456789');

            const options = fetchMock.mock.calls[1].arguments[1];

            assert.strictEqual(options.body.get('__RequestVerificationToken'), 'abc-123');
            assert.strictEqual(options.body.get('ProNumbers'), '123456789');
            assert.strictEqual(options.headers.cookie, 'a=1; b=2');
        });

        await t.test('should add back the leading zero of an 8-digit tracking number', async (t) => {
            const fetchMock = mockPage(t, card('012345678', deliveredRows));

            const actual = await new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('12345678');

            assert.strictEqual(fetchMock.mock.calls[1].arguments[1].body.get('ProNumbers'), '012345678');
            assert.strictEqual(actual.events.length, 3);
        });

        await t.test('should leave deliveredAt unset until the shipment is delivered', async (t) => {
            mockPage(t, card('123456789', pickedUpRows));

            const actual = await new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('123456789');

            assert.strictEqual(actual.events.length, 2);
            assert.strictEqual(actual.shippedAt.toISOString(), '2026-01-06T22:50:00.000Z');
            assert.strictEqual(actual.deliveredAt, undefined);
        });

        await t.test('should ignore related shipments', async (t) => {
            mockPage(t, card('987654321', deliveredRows) + card('123456789', pickedUpRows) + card('987654322', deliveredRows));

            const actual = await new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('123456789');

            assert.strictEqual(actual.events.length, 2);
            assert.strictEqual(actual.deliveredAt, undefined);
        });

        await t.test('should reject a page with no result for the tracking number', async (t) => {
            mockPage(t, '<html></html>');

            await assert.rejects(() => new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('123456789'), { message: 'TForce Freight tracking page has no result for this tracking number' });
        });

        await t.test('should not retry a 4xx', async (t) => {
            const fetchMock = mockPage(t, '', 403);

            await assert.rejects(() => new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('123456789'), (err) => {
                assert.strictEqual(err.cause.status, 403);

                return true;
            });

            assert.strictEqual(fetchMock.mock.calls.length, 2);
        });

        await t.test('should retry a 5xx with a new token', async (t) => {
            const fetchMock = mockPage(t, '', 500);

            await assert.rejects(() => new TForceFreight({ defaultTimezone: 'America/Chicago' }).track('123456789'), (err) => {
                assert.strictEqual(err.cause.status, 500);

                return true;
            });

            // async.retry's default of 5 attempts, each loading the form and submitting it
            assert.strictEqual(fetchMock.mock.calls.length, 10);
        });
    });
});
