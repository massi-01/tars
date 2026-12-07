// Silences the (very verbose) application logs while a test is running.
const original = {};
const METHODS = ["log", "warn", "error"];

exports.mochaHooks = {
    beforeEach() {
        for (const method of METHODS) {
            original[method] = console[method];
            console[method] = () => { };
        }
    },
    afterEach() {
        for (const method of METHODS) {
            console[method] = original[method];
        }
    }
};
