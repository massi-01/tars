/**
 * Declares a test for the CORRECT behaviour of something that is currently broken.
 * - fails because of the bug -> reported as pending, the suite stays green
 * - fails for another reason -> real failure
 * - passes                   -> failure asking to turn it into a normal test()
 * @param {string} title
 * @param {() => any} fn
 * @param {RegExp} [expectedError] - message of the error caused by the bug (default: a failed assertion)
 */
function knownBug(title, fn, expectedError) {
    test(`[KNOWN BUG] ${title}`, async function () {
        try {
            await fn();
        } catch (error) {
            const expected = expectedError ? expectedError.test(error.message) : error.code === "ERR_ASSERTION";
            if (!expected) throw error;
            return this.skip();
        }
        throw new Error("This bug looks fixed: replace knownBug(...) with test(...).");
    });
}

module.exports = { knownBug };
