const moment = require('moment-timezone');

// Throws for a date it can't read. An invalid date becomes null in JSON, which looks like something that hasn't happened.
module.exports = function(value, format, timezone) {
    const date = moment.tz(value, format, true, timezone);

    if (!date.isValid()) {
        throw new Error(`Date "${value}" is not in a known format`);
    }

    return date.toDate();
};
