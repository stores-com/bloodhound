const assert = require('node:assert');
const test = require('node:test');

const Bloodhound = require('../../index');
const GOFO = require('../../carriers/gofo');

const deliveredResponse = {
    code: 200,
    data: {
        error: { errorCount: 0, other: [] },
        success: [{
            trackEventList: [
                {
                    processCity: 'DALLAS',
                    processCode: '205',
                    processContent: 'Delivered',
                    processDate: '2026-01-08T18:05:00Z',
                    processPostCode: '75201',
                    processProvince: 'TX'
                },
                {
                    processCity: 'CHICAGO',
                    processCode: '200',
                    processContent: 'Picked up',
                    processDate: '2026-01-05T15:30:00Z',
                    processPostCode: '60601',
                    processProvince: 'IL'
                },
                {
                    processCity: 'DALLAS',
                    processCode: '203',
                    processContent: 'Out for delivery',
                    processDate: '2026-01-08T13:10:00Z',
                    processPostCode: '75201',
                    processProvince: 'TX'
                }
            ]
        }]
    },
    success: 1
};

const unknownResponse = {
    code: 200,
    data: {
        error: { errorCount: 1, other: ['CR000000000000'] },
        success: []
    },
    success: 1
};

test('GOFO', { timeout: 30000 }, async (t) => {
    const bloodhound = new Bloodhound();

    await t.test('gofo.isTrackingNumberValid', { concurrency: true }, async (t) => {
        const gofo = new GOFO();

        const validTrackingNumbers = [
            'CR000485623975',
            'cr000485623975',
            'CR 0004 8562 3975'
        ];

        const invalidTrackingNumbers = [
            // Too short
            'CR12345678901',
            // Too long
            'CR0004856239751',
            // Wrong prefix
            'AB000485623975',
            // Invalid characters in CR format
            'CR00048562397A',
            // GF format (not auto-detected, but can be tracked explicitly)
            'GF1234567890CN',
            // UPS format
            '1Z12345E0205271688',
            // Random numbers
            '1234567890',
            // Empty string
            '',
            // FedEx format
            '449044304137821'
        ];

        await t.test('should detect valid GOFO tracking numbers', () => {
            validTrackingNumbers.forEach(trackingNumber => {
                if (!gofo.isTrackingNumberValid(trackingNumber)) {
                    assert.fail(`${trackingNumber} should be recognized as a valid GOFO tracking number`);
                }
            });
        });

        await t.test('should not detect invalid GOFO tracking numbers', () => {
            invalidTrackingNumbers.forEach(trackingNumber => {
                if (gofo.isTrackingNumberValid(trackingNumber)) {
                    assert.fail(`${trackingNumber} should not be recognized as a valid GOFO tracking number`);
                }
            });
        });
    });

    await t.test('gofo.track', async (t) => {
        await t.test('should return tracking information for a delivered package', async (t) => {
            const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json(deliveredResponse));

            const actual = await bloodhound.track('cr 0001 2345 6789', 'gofo');

            assert.deepStrictEqual(JSON.parse(fetchMock.mock.calls[0].arguments[1].body), { numberList: ['CR000123456789'] });
            assert.deepStrictEqual(actual, {
                carrier: 'GOFO',
                deliveredAt: new Date('2026-01-08T18:05:00Z'),
                events: [
                    {
                        address: { city: 'DALLAS', state: 'TX', zip: '75201' },
                        date: new Date('2026-01-08T18:05:00Z'),
                        description: 'Delivered',
                        details: '205'
                    },
                    {
                        address: { city: 'DALLAS', state: 'TX', zip: '75201' },
                        date: new Date('2026-01-08T13:10:00Z'),
                        description: 'Out for delivery',
                        details: '203'
                    },
                    {
                        address: { city: 'CHICAGO', state: 'IL', zip: '60601' },
                        date: new Date('2026-01-05T15:30:00Z'),
                        description: 'Picked up',
                        details: '200'
                    }
                ],
                raw: deliveredResponse,
                shippedAt: new Date('2026-01-05T15:30:00Z'),
                url: 'https://www.gofoexpress.com/tracking.html?searchID=CR000123456789'
            });
        });

        await t.test('should return empty events for an unknown tracking number', async (t) => {
            t.mock.method(globalThis, 'fetch', async () => Response.json(unknownResponse));

            const actual = await bloodhound.track('CR000000000000', 'gofo');

            assert.deepStrictEqual(actual.events, []);
            assert.strictEqual(actual.deliveredAt, undefined);
            assert.strictEqual(actual.shippedAt, undefined);
        });
    });
});
