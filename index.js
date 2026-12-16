const AAACooper = require('./carriers/aaaCooper');
const ABFFreight = require('./carriers/abfFreight');
const Amazon = require('./carriers/amazon');
const Averitt = require('./carriers/averitt');
const CentralTransport = require('./carriers/centralTransport');
const DHL = require('./carriers/dhl');
const Estes = require('./carriers/estes');
const FedEx = require('./carriers/fedEx');
const GOFO = require('./carriers/gofo');
const OldDominion = require('./carriers/oldDominion');
const OnTrac = require('./carriers/onTrac');
const PitneyBowes = require('./carriers/pitneyBowes');
const RLCarriers = require('./carriers/rlCarriers');
const Roadrunner = require('./carriers/roadrunner');
const Saia = require('./carriers/saia');
const TForceFreight = require('./carriers/tforceFreight');
const UniUni = require('./carriers/uniUni');
const XPO = require('./carriers/xpo');
const UPS = require('./carriers/ups');
const USPS = require('./carriers/usps');

function Bloodhound(options) {
    // Options are optional
    if (!options) {
        options = {};
    }

    // Propagate defaultTimezone to carriers that need it
    const defaultTimezone = options.defaultTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

    // Ensure DHL options exist
    if (!options.dhl) {
        options.dhl = {};
    }

    options.dhl.defaultTimezone = defaultTimezone;

    if (options.abfFreight) {
        options.abfFreight.defaultTimezone = defaultTimezone;
    }

    if (options.pitneyBowes) {
        options.pitneyBowes.defaultTimezone = defaultTimezone;
    }

    if (options.rlCarriers) {
        options.rlCarriers.defaultTimezone = defaultTimezone;
    }

    if (options.saia) {
        options.saia.defaultTimezone = defaultTimezone;
    }

    if (options.usps) {
        options.usps.defaultTimezone = defaultTimezone;
    }

    // UPS gets the caller's value unresolved: Mail Innovations activities are the only UPS timestamps without an
    // offset, and they assume UTC rather than the host machine's timezone when the caller sets no defaultTimezone
    if (options.ups) {
        options.ups.defaultTimezone = options.defaultTimezone;
    }

    // Allow DHL to use DHL eCommerce Solutions
    if (options.dhlEcommerceSolutions) {
        options.dhl.dhlEcommerceSolutions = options.dhlEcommerceSolutions;
    }

    const aaaCooper = new AAACooper({ defaultTimezone: defaultTimezone });
    const abfFreight = new ABFFreight(options && options.abfFreight);
    const amazon = new Amazon(options && options.amazon);
    const averitt = new Averitt({ defaultTimezone: defaultTimezone });
    const centralTransport = new CentralTransport({ defaultTimezone: defaultTimezone });
    const dhl = new DHL(options && options.dhl);
    const estes = new Estes();
    const fedEx = new FedEx(options && options.fedEx);
    const gofo = new GOFO(options && options.gofo);
    const oldDominion = new OldDominion(options && options.oldDominion);
    const onTrac = new OnTrac(options && options.onTrac);
    const pitneyBowes = new PitneyBowes(options && options.pitneyBowes);
    const rlCarriers = new RLCarriers(options && options.rlCarriers);
    const roadrunner = new Roadrunner({ defaultTimezone: defaultTimezone });
    const saia = new Saia(options && options.saia);
    const tforceFreight = new TForceFreight({ defaultTimezone: defaultTimezone });
    const uniUni = new UniUni(options && options.uniUni);
    const xpo = new XPO(options && options.xpo);
    const ups = new UPS(options && options.ups);
    const usps = new USPS(options && options.usps);

    this.guessCarrier = (trackingNumber) => {
        if (amazon.isTrackingNumberValid(trackingNumber)) {
            return 'Amazon';
        } else if (dhl.isTrackingNumberValid(trackingNumber)) {
            return 'DHL';
        } else if (fedEx.isTrackingNumberValid(trackingNumber)) {
            return 'FedEx';
        } else if (gofo.isTrackingNumberValid(trackingNumber)) {
            return 'GOFO';
        } else if (onTrac.isTrackingNumberValid(trackingNumber)) {
            return 'OnTrac';
        } else if (uniUni.isTrackingNumberValid(trackingNumber)) {
            return 'UniUni';
        } else if (xpo.isTrackingNumberValid(trackingNumber)) {
            return 'XPO';
        } else if (ups.isTrackingNumberValid(trackingNumber)) {
            return 'UPS';
        } else if (usps.isTrackingNumberValid(trackingNumber)) {
            return 'USPS';
        } else {
            return undefined;
        }
    };

    this.track = (trackingNumber, options, callback) => {
        // 3.x accepted a callback. Throw instead of returning a promise the caller isn't awaiting.
        if (typeof callback === 'function' || typeof options === 'function') {
            throw new TypeError('bloodhound.track() no longer accepts a callback. Await the returned promise instead.');
        }

        // Backwards compatibility
        if (typeof options === 'string') {
            options = {
                carrier: options
            };
        }

        if (!options) {
            options = {};
        }

        // These stay rejections rather than throws. Only misuse of the removed callback argument
        // throws synchronously; everything a caller can hit at runtime arrives on the promise,
        // which is where it did before the carriers returned promises of their own.
        if (!trackingNumber) {
            return Promise.reject(new Error('Tracking number is not specified.'));
        }

        // Try to guess the carrier
        if (!options.carrier) {
            options.carrier = this.guessCarrier(trackingNumber);

            // If we still don't know the carrier return an error
            if (!options.carrier) {
                return Promise.reject(new Error('Unknown carrier.'));
            }
        }

        options.carrier = options.carrier.toLowerCase();
        trackingNumber = trackingNumber.replace(/\s/g, '');
        trackingNumber = trackingNumber.toUpperCase();

        let carrier;

        if (options.carrier === 'aaa cooper') {
            carrier = aaaCooper;
        } else if (['abf freight', 'abf freight systems'].includes(options.carrier)) {
            carrier = abfFreight;
        } else if (['amazon', 'amazon shipping'].includes(options.carrier)) {
            carrier = amazon;
        } else if (['averitt', 'averitt express'].includes(options.carrier)) {
            carrier = averitt;
        } else if (options.carrier === 'central transport') {
            carrier = centralTransport;
        } else if (options.carrier === 'dhl') {
            carrier = dhl;
        } else if (['estes', 'estes express'].includes(options.carrier)) {
            carrier = estes;
        } else if (options.carrier === 'fedex') {
            carrier = fedEx;
        } else if (options.carrier === 'gofo') {
            carrier = gofo;
        } else if (options.carrier === 'old dominion') {
            carrier = oldDominion;
        } else if (['lasership', 'ontrac'].includes(options.carrier)) {
            carrier = onTrac;
        } else if (['newgistics', 'pitney bowes'].includes(options.carrier)) {
            carrier = pitneyBowes;
        } else if (['r+l', 'r+l carriers'].includes(options.carrier)) {
            carrier = rlCarriers;
        } else if (['roadrunner', 'roadrunner freight'].includes(options.carrier)) {
            carrier = roadrunner;
        } else if (['saia', 'saia ltl freight'].includes(options.carrier)) {
            carrier = saia;
        } else if (options.carrier === 'tforce freight') {
            carrier = tforceFreight;
        } else if (options.carrier === 'uniuni') {
            carrier = uniUni;
        } else if (options.carrier === 'ups') {
            carrier = ups;
        } else if (options.carrier === 'usps') {
            carrier = usps;
        } else if (options.carrier === 'xpo') {
            carrier = xpo;
        } else {
            return Promise.reject(new Error(`Carrier ${options.carrier} is not supported.`));
        }

        return carrier.track(trackingNumber, options);
    };
}

module.exports = Bloodhound;