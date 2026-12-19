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

function renderQuestion({ key, text, options }) {
    const buttons = options.map(option =>
        `        <button data-key="${key}" data-value="${option}">${option}</button>`);
    return `
    <h2>${text}</h2>
    <div class="button-group">
${buttons.join('\n')}
    </div>`;
}

function renderBody() {
    return `${QUESTIONS.map(renderQuestion).join('\n')}

    <button id="save" class="save-btn">Save configuration</button>`;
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
