const vscode = require('vscode');
const { openProfileQuizView } = require('../webviews/profileQuizView');
const { formatProfileForDisplay } = require('../services/profileService');

/**
 * Opens the Theory of Mind quiz, unless the profile is already configured, and saves the answers.
 * @returns {Promise<object|undefined>} the profile, or undefined if the quiz is closed
 */
async function runTomQuiz({ extensionUri, profileService }) {
    const profile = profileService.getProfile();
    if (profile) {
        vscode.window.showInformationMessage("User profile already configured.");
        return profile;
    }

    return openProfileQuizView(extensionUri, async (answers) => {
        const savedProfile = await profileService.saveProfile(answers);
        vscode.window.showInformationMessage("Configuration saved successfully!");
        return savedProfile;
    });
}

async function flushUserMind({ profileService }) {
    await profileService.resetProfile();
}

function showUserMentalState({ profileService }) {
    const profile = profileService.getProfile();
    vscode.window.showInformationMessage(profile ? formatProfileForDisplay(profile) : "No user profile found.");
}

module.exports = { runTomQuiz, flushUserMind, showUserMentalState };
