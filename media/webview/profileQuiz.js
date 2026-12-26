const vscode = acquireVsCodeApi();
const steps = Array.from(document.querySelectorAll('[data-step]'));
const buttons = Array.from(document.querySelectorAll('button[data-key]'));
const review = document.getElementById('review');
const back = document.getElementById('back');
const next = document.getElementById('next');
const save = document.getElementById('save');
const error = document.getElementById('error');

const draft = vscode.getState() || {};
const answers = draft.answers || {};
let current = Number.isInteger(draft.current)
    ? Math.max(0, Math.min(draft.current, steps.length))
    : 0;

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

    document.getElementById('step-label').textContent = reviewing
        ? 'Review your answers'
        : `Question ${current + 1} of ${steps.length}`;
    document.getElementById('progress').value = current + 1;

    back.disabled = current === 0;
    next.hidden = reviewing;
    save.hidden = !reviewing;

    if (reviewing) {
        steps.forEach(({ dataset: { step: key } }) => {
            const answer = answers[key];
            document.getElementById(`answer-${key}`).textContent =
                Array.isArray(answer) ? answer.join(', ') : answer || 'Not answered';
        });
    }

    error.textContent = '';
    vscode.setState({ answers, current });
    if (focusHeading) {
        (reviewing ? review : steps[current]).querySelector('h2').focus();
    }
}

buttons.forEach(button => {
    button.addEventListener('click', () => {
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

next.addEventListener('click', () => {
    if (current >= steps.length) return;
    if (!isAnswered(steps[current].dataset.step)) {
        error.textContent = 'Please select an answer before continuing.';
        return;
    }
    current++;
    render(true);
});

back.addEventListener('click', () => {
    if (current === 0) return;
    current--;
    render(true);
});

save.addEventListener('click', () => {
    if (current !== steps.length || steps.some(step => !isAnswered(step.dataset.step))) {
        return;
    }
    save.disabled = true;
    back.disabled = true;
    vscode.postMessage({ type: 'saveConfig', value: answers });
});

render();
