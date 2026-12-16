const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');

function row(date, time, description) {
    return `
<tr class="updatedContentCSS">
    <td>
        <span id="bodyContent_grdViewTraceInfo_ctl02_lblDate">${date}<br /></span>
    </td><td>
        <span id="bodyContent_grdViewTraceInfo_ctl02_lblTime">${time}<br /></span>
    </td><td>
        <span id="bodyContent_grdViewTraceInfo_ctl02_lblDescription">${description}<br /></span>
    </td>
</tr>`;
}

const pickedUpRows = row('2026-01-07', '01:41', 'Shipment departed DALLAS Service Center') + row('2026-01-06', '14:30', 'Shipment Picked Up From Shipper In DALLAS, TX');
const deliveredRows = row('2026-01-08', '11:13', 'Delivered To Consignee In COLUMBUS, OH') + row('2026-01-08', '04:05', 'Shipment arrived at destination Service Center   GROVE CITY, OH') + pickedUpRows;

function mockPage(t, body, status) {
    return t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(body, { status: status || 200 })));
}

test('AAA Cooper', async (t) => {
    const bloodhound = new Bloodhound({ defaultTimezone: 'America/Chicago' });

    await t.test('should map a delivered shipment in defaultTimezone, newest event first', async (t) => {
        const fetchMock = mockPage(t, deliveredRows);
        const actual = await bloodhound.track('12345678-9', 'AAA Cooper');

        assert.strictEqual(fetchMock.mock.calls[0].arguments[0], 'https://www.aaacooper.com/pwb/Transit/ProTrackResults.aspx?ProNum=12345678-9&AllAccounts=true');
        assert.strictEqual(actual.carrier, 'AAA Cooper');
        assert.strictEqual(actual.url, 'https://www.aaacooper.com/pwb/Transit/ProTrackResults.aspx?ProNum=12345678-9&AllAccounts=true');
        assert.deepStrictEqual(actual.deliveredAt, new Date('2026-01-08T17:13:00.000Z'));
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:00.000Z'));
        assert.deepStrictEqual(actual.events, [{
            address: { city: 'COLUMBUS', state: 'OH' },
            date: new Date('2026-01-08T17:13:00.000Z'),
            description: 'Delivered To Consignee In COLUMBUS, OH'
        }, {
            address: { city: 'GROVE CITY', state: 'OH' },
            date: new Date('2026-01-08T10:05:00.000Z'),
            description: 'Shipment arrived at destination Service Center GROVE CITY, OH'
        }, {
            address: { city: undefined, state: undefined },
            date: new Date('2026-01-07T07:41:00.000Z'),
            description: 'Shipment departed DALLAS Service Center'
        }, {
            address: { city: 'DALLAS', state: 'TX' },
            date: new Date('2026-01-06T20:30:00.000Z'),
            description: 'Shipment Picked Up From Shipper In DALLAS, TX'
        }]);
    });

    await t.test('should leave deliveredAt unset until the shipment is delivered', async (t) => {
        mockPage(t, pickedUpRows);
        const actual = await bloodhound.track('12345678', 'AAA Cooper');

        assert.strictEqual(actual.deliveredAt, undefined);
        assert.deepStrictEqual(actual.shippedAt, new Date('2026-01-06T20:30:00.000Z'));
    });

    for (const message of ['PRO NOT FOUND IN SYSTEM', 'PRONUMBER FOUND, BUT IT HAS BEEN VOIDED']) {
        await t.test(`should return empty events for ${message}`, async (t) => {
            mockPage(t, `<span class="ErrorText">\n    ${message}</span>`);
            const actual = await bloodhound.track('12345678', 'AAA Cooper');

            assert.strictEqual(actual.events.length, 0);
            assert.strictEqual(actual.deliveredAt, undefined);
            assert.strictEqual(actual.shippedAt, undefined);
        });
    }

    await t.test('should reject a page with no shipment history', async (t) => {
        mockPage(t, '<html></html>');

        await assert.rejects(bloodhound.track('12345678', 'AAA Cooper'), { message: 'AAA Cooper tracking page has no shipment history' });
    });

    await t.test('should not retry a 4xx', async (t) => {
        const fetchMock = mockPage(t, '', 403);

        await assert.rejects(bloodhound.track('12345678', 'AAA Cooper'), err => err.cause.status === 403);
        assert.strictEqual(fetchMock.mock.calls.length, 1);
    });

    await t.test('should retry a 5xx', async (t) => {
        const fetchMock = mockPage(t, '', 500);

        await assert.rejects(bloodhound.track('12345678', 'AAA Cooper'), err => err.cause.status === 500);
        assert.strictEqual(fetchMock.mock.calls.length, 5);
    });
});
