const vscode = require('vscode');
const { openFormView } = require('./formView');

/** Questions of the quiz. `key` is the field of the profile (contract A); texts can be changed freely. */
const QUESTIONS = [
    {
        key: 'experience',
        text: 'What is your programming experience level?',
        options: ['Beginner', 'Intermediate', 'Expert', 'Mentor/Professional']
    },
    {
        key: 'role',
        text: 'What is your current role?',
        options: ['Student', 'Junior Developer', 'Senior Developer', 'Researcher']
    },
    {
        key: 'purpose',
        text: 'Why are you using this extension?',
        options: ['To learn a language', 'To boost productivity', 'To prepare for an exam or interview', 'To write cleaner code']
    },
    {
        key: 'explanationStyle',
        text: 'How do you prefer to receive explanations?',
        options: ['Short and direct', 'Detailed and technical']
    },
    {
        key: 'languages',
        text: 'Which languages do you mainly use?',
        options: ['JavaScript', 'Python', 'TypeScript', 'C++', 'Java', 'Other']
    },
    {
        key: 'goal',
        text: 'What is your main goal with this extension?',
        options: ['Learning new things', 'Saving time', 'Better understanding my code', 'Getting real-time development help']
    },
    {
        key: 'tone',
        text: 'What tone do you prefer from the assistant?',
        options: ['Friendly', 'Professional', 'Neutral']
    }
];

/**
 * Validates the data received from the WebView, not just the visible form.
 * The profile service retains responsibility for normalization and persistence.
 */
function validateProfileAnswers(answers) {
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
        throw new Error('Invalid profile answers.');
    }

    if (Object.keys(answers).some(key => !QUESTIONS.some(q => q.key === key))) {
        throw new Error('Unknown profile field.');
    }

    for (const { key, options } of QUESTIONS) {
        const value = Object.hasOwn(answers, key) ? answers[key] : undefined;
        if (key === 'languages') {
            if (!Array.isArray(value) || value.length === 0 ||
                new Set(value).size !== value.length ||
                Array.from(value).some(language => !options.includes(language))) {
                throw new Error('Select one or more valid programming languages.');
            }
        } else if (!options.includes(value)) {
            throw new Error(`Invalid or missing answer: ${key}.`);
        }
    }
}

function renderQuestion({ key, text, options }, index, profile) {
    const buttons = options.map(option => {
        const selected = key === 'languages'
            ? Array.isArray(profile?.languages) && profile.languages.includes(option)
            : profile?.[key] === option;
        return `<button type="button" class="option" data-key="${key}" data-value="${option}" aria-pressed="${selected}">${option}</button>`;
    }).join('\n');

    return `
    <section class="step" data-step="${key}" ${index === 0 ? '' : 'hidden'}>
        <h2 tabindex="-1">${text}</h2>
        ${key === 'languages' ? '<p class="hint">Select one or more languages.</p>' : ''}
        <div class="button-group">${buttons}</div>
    </section>`;
}

function renderBody(profile) {
    return `
    <main class="wizard">
        <h1>Theory of Mind</h1>
        <p class="hint">${profile ? 'Update your preferences for TARS explanations.' : 'Personalize the explanations you receive from TARS.'}</p>

        <p id="step-label" role="status"></p>
        <progress id="progress" max="${QUESTIONS.length + 1}" value="1" aria-label="Questionnaire progress"></progress>

        ${QUESTIONS.map((question, index) => renderQuestion(question, index, profile)).join('\n')}

        <section id="review" data-mode="${profile ? 'existing' : 'new'}" hidden>
            <h2 tabindex="-1">${profile ? 'Your profile' : 'Review your profile'}</h2>
            <dl>
                ${QUESTIONS.map(({ key, text }) =>
                    `<dt>${text}</dt>
                    <dd class="review-answer">
                        <span id="answer-${key}"></span>
                        <button type="button" class="secondary review-edit" data-edit-step="${key}" aria-label="Edit: ${text}">Edit</button>
                    </dd>`
                ).join('\n')}
            </dl>
            <p id="review-status" class="hint" role="status"></p>
        </section>

        <p id="error" role="alert"></p>
        <nav class="navigation" aria-label="Questionnaire navigation">
            <button type="button" id="back" class="secondary">Back</button>
            <button type="button" id="next">Next</button>
            <button type="button" id="save" hidden>${profile ? 'Save changes' : 'Save profile'}</button>
        </nav>
    </main>`;
}

/**
 * @param {vscode.Uri} extensionUri
 * @param {(answers: object) => Promise<any>} onSubmit - receives { [key]: selected option }
 * @param {object|null} [profile] - the previously saved, normalized profile
 */
function openProfileQuizView(extensionUri, onSubmit, profile = null) {
    return openFormView({
        extensionUri,
        viewType: 'quizWebview',
        title: 'Theory Of Mind Profiler',
        column: vscode.ViewColumn.Beside,
        assetName: 'profileQuiz',
        body: renderBody(profile),
        messageType: 'saveConfig',
        onSubmit: async (answers) => {
            validateProfileAnswers(answers);
            return onSubmit(answers);
        }
    });
}

module.exports = { openProfileQuizView, QUESTIONS, validateProfileAnswers };
