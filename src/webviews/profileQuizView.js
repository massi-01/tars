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

function renderQuestion({ key, text, options }, index) {
    const buttons = options.map(option =>
        `<button type="button" class="option" data-key="${key}" data-value="${option}" aria-pressed="false">${option}</button>`
    ).join('\n');

    return `
    <section class="step" data-step="${key}" ${index === 0 ? '' : 'hidden'}>
        <h2 tabindex="-1">${text}</h2>
        ${key === 'languages' ? '<p class="hint">Select one or more languages.</p>' : ''}
        <div class="button-group">${buttons}</div>
    </section>`;
}

function renderBody() {
    return `
    <main class="wizard">
        <h1>Theory of Mind</h1>
        <p class="hint">Personalize the explanations you receive from TARS.</p>

        <p id="step-label" role="status"></p>
        <progress id="progress" max="${QUESTIONS.length + 1}" value="1" aria-label="Questionnaire progress"></progress>

        ${QUESTIONS.map(renderQuestion).join('\n')}

        <section id="review" hidden>
            <h2 tabindex="-1">Review your profile</h2>
            <dl>
                ${QUESTIONS.map(({ key, text }) =>
                    `<dt>${text}</dt><dd id="answer-${key}"></dd>`
                ).join('\n')}
            </dl>
        </section>

        <p id="error" role="alert"></p>
        <nav class="navigation" aria-label="Questionnaire navigation">
            <button type="button" id="back" class="secondary">Back</button>
            <button type="button" id="next">Next</button>
            <button type="button" id="save" hidden>Save profile</button>
        </nav>
    </main>`;
}

/**
 * @param {vscode.Uri} extensionUri
 * @param {(answers: object) => Promise<any>} onSubmit - receives { [key]: selected option }
 */
function openProfileQuizView(extensionUri, onSubmit) {
    return openFormView({
        extensionUri,
        viewType: 'quizWebview',
        title: 'Theory Of Mind Profiler',
        column: vscode.ViewColumn.Beside,
        assetName: 'profileQuiz',
        body: renderBody(),
        messageType: 'saveConfig',
        onSubmit
    });
}

module.exports = { openProfileQuizView, QUESTIONS };
