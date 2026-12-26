/** Complete, valid answers for tests that exercise the questionnaire boundary. */
function validProfileAnswers(overrides = {}) {
    return {
        experience: 'Expert',
        role: 'Student',
        purpose: 'To learn a language',
        explanationStyle: 'Detailed and technical',
        languages: ['JavaScript', 'Python'],
        goal: 'Learning new things',
        tone: 'Friendly',
        ...overrides
    };
}

module.exports = { validProfileAnswers };
