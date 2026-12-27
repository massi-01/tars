const vscode = acquireVsCodeApi();
const steps = Array.from(document.querySelectorAll('[data-step]'));
const buttons = Array.from(document.querySelectorAll('button[data-key]'));
const review = document.getElementById('review');
const editButtons = Array.from(document.querySelectorAll('button[data-edit-step]'));
const existingProfile = review.dataset.mode === 'existing';
const back = document.getElementById('back');
const next = document.getElementById('next');
const save = document.getElementById('save');
const error = document.getElementById('error');

// The extension marks previously saved choices in the initial HTML.
const initialAnswers = {};
buttons.forEach(button => {
    if (button.getAttribute('aria-pressed') !== 'true') return;
    const { key, value } = button.dataset;
    if (key === 'languages') {
        (initialAnswers.languages ||= []).push(value);
    } else {
        initialAnswers[key] = value;
    }
});

const draft = vscode.getState() || {};
const answers = draft.answers || { ...initialAnswers };
let current = Number.isInteger(draft.current)
    ? Math.max(0, Math.min(draft.current, steps.length))
    : existingProfile ? steps.length : 0;
let editingFromReview = Boolean(draft.editingFromReview) && current < steps.length;
let previousAnswer = draft.previousAnswer;
let submitting = false;

function isSelected(button) {
    const { key, value } = button.dataset;
    return key === 'languages'
        ? (answers.languages || []).includes(value)
        : answers[key] === value;
}

function isAnswered(key) {
    return key === 'languages'
        ? Array.isArray(answers.languages) && answers.languages.length > 0
        : Boolean(answers[key]);
}

function hasChanges() {
    return steps.some(({ dataset: { step: key } }) => {
        if (key === 'languages') {
            const original = [...(initialAnswers.languages || [])].sort();
            const updated = [...(answers.languages || [])].sort();
            return original.length !== updated.length ||
                original.some((language, index) => language !== updated[index]);
        }
        return initialAnswers[key] !== answers[key];
    });
}

function isComplete() {
    return steps.every(step => isAnswered(step.dataset.step));
}

function canSave() {
    return isComplete() && (!existingProfile || hasChanges());
}

function render(focusHeading = false) {
    const reviewing = current === steps.length;

    steps.forEach((step, index) => {
        step.hidden = reviewing || index !== current;
    });
    review.hidden = !reviewing;

    buttons.forEach(button => {
        const selected = isSelected(button);
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
    });

    const changed = hasChanges();
    document.getElementById('step-label').textContent = reviewing
        ? (existingProfile ? (changed ? 'Unsaved changes' : 'Saved profile') : 'Review your answers')
        : (editingFromReview ? 'Editing an answer' : `Question ${current + 1} of ${steps.length}`);
    const progress = document.getElementById('progress');
    progress.hidden = existingProfile;
    progress.value = current + 1;

    back.hidden = reviewing && existingProfile;
    back.disabled = current === 0 && !editingFromReview;
    back.textContent = editingFromReview ? 'Cancel edit' : 'Back';
    next.hidden = reviewing;
    next.textContent = editingFromReview ? 'Apply' : 'Next';
    save.hidden = !reviewing;
    save.disabled = !canSave() || submitting;

    if (reviewing) {
        steps.forEach(({ dataset: { step: key } }) => {
            const answer = answers[key];
            document.getElementById(`answer-${key}`).textContent =
                Array.isArray(answer) ? answer.join(', ') || 'Not answered' : answer || 'Not answered';
        });
        document.getElementById('review-status').textContent = !isComplete()
            ? 'Complete the missing answers before saving.'
            : !existingProfile
                ? 'Check your answers. Select Edit to correct any response.'
                : changed
                    ? 'Select Save changes to update your profile. Closing this tab discards unsaved changes.'
                    : 'Select Edit to update an answer, or close this tab when you are finished.';
    }

    error.textContent = '';
    vscode.setState({ answers, current, editingFromReview, previousAnswer });
    if (focusHeading) {
        (reviewing ? review : steps[current]).querySelector('h2').focus();
    }
}

buttons.forEach(button => {
    button.addEventListener('click', () => {
        if (submitting || steps[current]?.dataset.step !== button.dataset.key) return;
        const { key, value } = button.dataset;
        if (key === 'languages') {
            const selected = answers.languages || [];
            answers.languages = selected.includes(value)
                ? selected.filter(language => language !== value)
                : [...selected, value];
        } else {
            answers[key] = value;
        }
        render();
    });
});

editButtons.forEach(button => {
    button.addEventListener('click', () => {
        if (current !== steps.length || submitting) return;
        const key = button.dataset.editStep;
        const index = steps.findIndex(step => step.dataset.step === key);
        if (index < 0) return;
        const answer = answers[key];
        previousAnswer = Array.isArray(answer) ? [...answer] : answer;
        current = index;
        editingFromReview = true;
        render(true);
    });
});

next.addEventListener('click', () => {
    if (current >= steps.length) return;
    if (!isAnswered(steps[current].dataset.step)) {
        error.textContent = 'Please select an answer before continuing.';
        return;
    }
    if (editingFromReview) {
        editingFromReview = false;
        previousAnswer = undefined;
        current = steps.length;
    } else {
        current++;
    }
    render(true);
});

back.addEventListener('click', () => {
    if (submitting) return;
    if (editingFromReview) {
        const key = steps[current].dataset.step;
        if (previousAnswer === undefined) delete answers[key];
        else answers[key] = previousAnswer;
        previousAnswer = undefined;
        editingFromReview = false;
        current = steps.length;
    } else {
        if (current === 0 || (existingProfile && current === steps.length)) return;
        current--;
    }
    render(true);
});

save.addEventListener('click', () => {
    if (submitting || current !== steps.length || !canSave()) return;
    submitting = true;
    save.disabled = true;
    back.disabled = true;
    vscode.postMessage({ type: 'saveConfig', value: answers });
});

render();
