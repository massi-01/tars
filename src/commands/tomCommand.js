const vscode = require('vscode');
const { ProfileService } = require('../services/profileService');

/**
 * Mostra il quiz in una WebView, salva il profilo normalizzato e risolve una Promise al salvataggio.
 * @param {vscode.ExtensionContext} context
 * @returns {Promise<object|undefined>}
 */
function runTomQuiz(context) {
    const profileService = new ProfileService(context);

    if (profileService.hasProfile()) {
        vscode.window.showInformationMessage("User profile already configured.");
        return Promise.resolve(profileService.getProfile());
    }

    const panel = vscode.window.createWebviewPanel(
        "quizWebview",
        "Theory Of Mind Profiler",
        vscode.ViewColumn.Beside,
        { enableScripts: true }
    );

    panel.webview.html = getQuizHtml();

    return new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
            if (!settled) {
                settled = true;
                resolve(value);
            }
        };

        panel.webview.onDidReceiveMessage(
            async (message) => {
                if (message.type === "saveConfig") {
                    const savedProfile = await profileService.saveProfile(message.value);
                    vscode.window.showInformationMessage("Configuration saved successfully!");
                    finish(savedProfile);
                }
            },
            undefined,
            context.subscriptions
        );

        if (typeof panel.onDidDispose === 'function') {
            panel.onDidDispose(() => {
                finish(undefined);
            }, null, context.subscriptions);
        }
    });
}

function getQuizHtml() {
    return `
        <!DOCTYPE html>
        <html lang="it">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Quiz VS Code</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; background-color: #1e1e1e; color: white; }
                h2 { color: #4fc3f7; margin-top: 30px; }
                .button-group { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
                button { padding: 10px 15px; cursor: pointer; border: none; border-radius: 6px; background-color: #2d2d2d; color: white; }
                button:hover, .selected { background-color: #007acc !important; }
                .save-btn { margin-top: 30px; padding: 12px 18px; background-color: #007acc; border-radius: 8px; font-weight: bold; }
            </style>
        </head>
        <body>
            <h2>What is your programming experience level?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'experience', 'Beginner')">Beginner</button>
                <button onclick="selectAnswer(this, 'experience', 'Intermediate')">Intermediate</button>
                <button onclick="selectAnswer(this, 'experience', 'Expert')">Expert</button>
                <button onclick="selectAnswer(this, 'experience', 'Mentor/Professional')">Mentor/Professional</button>
            </div>

            <h2>What is your current role?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'role', 'Student')">Student</button>
                <button onclick="selectAnswer(this, 'role', 'Junior Developer')">Junior Developer</button>
                <button onclick="selectAnswer(this, 'role', 'Senior Developer')">Senior Developer</button>
                <button onclick="selectAnswer(this, 'role', 'Researcher')">Researcher</button>
            </div>

            <h2>Why are you using this extension?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'purpose', 'To learn a language')">To learn a language</button>
                <button onclick="selectAnswer(this, 'purpose', 'To boost productivity')">To boost productivity</button>
                <button onclick="selectAnswer(this, 'purpose', 'To prepare for an exam or interview')">To prepare for an exam or interview</button>
                <button onclick="selectAnswer(this, 'purpose', 'To write cleaner code')">To write cleaner code</button>
            </div>

            <h2>How do you prefer to receive explanations?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'explanationStyle', 'Short and direct')">Short and direct</button>
                <button onclick="selectAnswer(this, 'explanationStyle', 'Detailed and technical')">Detailed and technical</button>
            </div>

            <h2>Which languages do you mainly use?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'languages', 'JavaScript')">JavaScript</button>
                <button onclick="selectAnswer(this, 'languages', 'Python')">Python</button>
                <button onclick="selectAnswer(this, 'languages', 'TypeScript')">TypeScript</button>
                <button onclick="selectAnswer(this, 'languages', 'C++')">C++</button>
                <button onclick="selectAnswer(this, 'languages', 'Java')">Java</button>
                <button onclick="selectAnswer(this, 'languages', 'Other')">Other</button>
            </div>

            <h2>What is your main goal with this extension?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'goal', 'Learning new things')">Learning new things</button>
                <button onclick="selectAnswer(this, 'goal', 'Saving time')">Saving time</button>
                <button onclick="selectAnswer(this, 'goal', 'Better understanding my code')">Better understanding my code</button>
                <button onclick="selectAnswer(this, 'goal', 'Getting real-time development help')">Getting real-time development help</button>
            </div>

            <h2>What tone do you prefer from the assistant?</h2>
            <div class="button-group">
                <button onclick="selectAnswer(this, 'tone', 'Friendly')">Friendly</button>
                <button onclick="selectAnswer(this, 'tone', 'Professional')">Professional</button>
                <button onclick="selectAnswer(this, 'tone', 'Neutral')">Neutral</button>
            </div>

            <div>
                <button class="save-btn" onclick="saveConfig()">Save configuration</button>
            </div>

            <script>
                const vscode = acquireVsCodeApi();
                const answers = {};
                function selectAnswer(button, key, answer) {
                    const parent = button.parentElement;
                    Array.from(parent.children).forEach(btn => btn.classList.remove("selected"));
                    button.classList.add("selected");
                    answers[key] = answer;
                }
                function saveConfig() {
                    vscode.postMessage({ type: "saveConfig", value: answers });
                }
            </script>
        </body>
        </html>
    `;
}

function getSavedAnswers(context) {
    const profileService = new ProfileService(context);
    return profileService.getProfile() || {};
}

async function flushUserMind(context) {
    const profileService = new ProfileService(context);
    await profileService.resetProfile();
}

function showUserMentalState(context) {
    const profileService = new ProfileService(context);
    if (!profileService.hasProfile()) {
        vscode.window.showInformationMessage("No user profile found.");
        return;
    }
    vscode.window.showInformationMessage(profileService.getFormattedProfile());
}

module.exports = {
    runTomQuiz,
    getSavedAnswers,
    flushUserMind,
    showUserMentalState
};