const vscode = require('vscode');
const { openProfileQuizView } = require('../webviews/profileQuizView');
const { formatProfileForDisplay } = require('../services/profileService');

/**
 * Opens the Theory of Mind wizard for a new or existing profile.
 * The previous profile remains unchanged until the user saves valid answers.
 * @returns {Promise<object|undefined>} the profile, or undefined if closed or saving fails
 */
async function runTomQuiz({ extensionUri, profileService }) {
    const profile = profileService.getProfile();

    try {
        return await openProfileQuizView(extensionUri, async (answers) => {
            const savedProfile = await profileService.saveProfile(answers);
            vscode.window.showInformationMessage("Configuration saved successfully!");
            return savedProfile;
        }, profile);
    } catch (error) {
        vscode.window.showErrorMessage(`Unable to save profile: ${error.message}`);
        return undefined;
    }
}

async function flushUserMind({ profileService }) {
    await profileService.resetProfile();
}

function showUserMentalState({ profileService }) {
    const profile = profileService.getProfile();
    vscode.window.showInformationMessage(profile ? formatProfileForDisplay(profile) : "No user profile found.");
}

module.exports = { runTomQuiz, flushUserMind, showUserMentalState };
