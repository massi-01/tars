const vscode = require('vscode');

/**
 * Calculates the maximum line length within a given range of lines in the document.
 * @param {vscode.TextDocument} document
 * @param {number} startLine
 * @param {number} endLine
 * @returns {number}
 */
function getMaxLineLength(document, startLine, endLine) {
    let maxLength = 0;
    for (let line = startLine; line <= endLine; line++) {
        maxLength = Math.max(maxLength, document.lineAt(line).text.length);
    }
    return maxLength;
}

/**
 * Creates a VSCode decoration type to visually display explanations alongside code.
 * @param {string} contentText
 * @param {vscode.ThemeColor} borderColor
 * @returns {vscode.TextEditorDecorationType}
 */
function createDecorationType(contentText, borderColor) {
    return vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        after: {
            contentText: `  ${contentText}`,
            color: new vscode.ThemeColor("editorInlayHint.foreground"),
            fontWeight: "normal",
        },
        borderColor: borderColor,
        borderStyle: 'solid',
        borderWidth: '0 0 0 1px',
    });
}

function distributeExplanationAcrossLines(explanation, numberOfLines) {
    const words = explanation.trim().split(/\s+/);
    const lines = Array.from({ length: numberOfLines }, () => []);

    const wordsPerLine = Math.ceil(words.length / numberOfLines);
    let wordIndex = 0;

    for (let i = 0; i < numberOfLines && wordIndex < words.length; i++) {
        while (lines[i].length < wordsPerLine && wordIndex < words.length) {
            lines[i].push(words[wordIndex]);
            wordIndex++;
        }
    }

    return lines.map(w => w.join(" "));
}

function normalizeWithOffsets(value) {
    const characters = [];
    const starts = [];
    const ends = [];
    let whitespaceStart = -1;

    for (let index = 0; index < value.length; index++) {
        if (/\s/.test(value[index])) {
            if (characters.length > 0 && whitespaceStart === -1) {
                whitespaceStart = index;
            }
            continue;
        }

        if (whitespaceStart !== -1) {
            characters.push(' ');
            starts.push(whitespaceStart);
            ends.push(index);
            whitespaceStart = -1;
        }
        characters.push(value[index]);
        starts.push(index);
        ends.push(index + 1);
    }

    return { text: characters.join(''), starts, ends };
}

/**
 * Finds code snippets ignoring differences in whitespace and line endings.
 * Every normalized character retains its original UTF-16 offset.
 */
function findLooseMatchRanges(documentText, matchText) {
    if (typeof matchText !== 'string') return [];
    const target = normalizeWithOffsets(matchText).text;
    if (!target) return [];

    const normalizedDocument = normalizeWithOffsets(documentText);
    const matches = [];
    let searchStart = 0;

    while (searchStart < normalizedDocument.text.length) {
        const normalizedStart = normalizedDocument.text.indexOf(target, searchStart);
        if (normalizedStart === -1) break;

        const normalizedEnd = normalizedStart + target.length - 1;
        matches.push({
            startIndex: normalizedDocument.starts[normalizedStart],
            endIndex: normalizedDocument.ends[normalizedEnd]
        });
        searchStart = normalizedStart + target.length;
    }

    return matches;
}

/** Renders the explanations in the editor and keeps track of them, so they can be hidden or removed. */
class DecorationManager {
    constructor() {
        this.decorations = [];
        this.decorationsVisible = true;
        this.decoratedIndexes = [];
        this.decorationEditor = undefined;
    }

    /** The visibility is scoped to the editor that owns the current annotations. */
    getVisibility(editor = vscode.window.activeTextEditor) {
        if (!editor || editor !== this.decorationEditor || this.decorations.length === 0) {
            return 'none';
        }
        return this.decorationsVisible ? 'visible' : 'hidden';
    }

    clear(editor = vscode.window.activeTextEditor) {
        for (const { type } of this.decorations) {
            if (editor && editor === this.decorationEditor) editor.setDecorations(type, []);
            // Disposing removes the decoration even when the previous editor is not active.
            if (typeof type.dispose === 'function') type.dispose();
        }
        this.decorations = [];
        this.decoratedIndexes = [];
        this.decorationsVisible = true;
        this.decorationEditor = undefined;
    }

    toggle(editor = vscode.window.activeTextEditor) {
        if (this.getVisibility(editor) === 'none') {
            return;
        }
        if (this.decorationsVisible) {
            this.decorations.forEach(({ type }) => {
                editor.setDecorations(type, []);
            });
            this.decorationsVisible = false;
        } else {
            this.decorations.forEach(({ type, range }) => {
                editor.setDecorations(type, [range]);
            });
            this.decorationsVisible = true;
        }
    }

    decorateExplanation(editor, document, element, elementIndex, matchText) {
        const matchRanges = findLooseMatchRanges(document.getText(), matchText);

        if (matchRanges.length === 0) {
            console.warn("⚠️ Match not found for matchText:");
            console.warn(matchText);
            return [];
        }

        if (this.decorationEditor && this.decorationEditor !== editor) this.clear(editor);

        const explanation = element["description"];
        const allDecorations = [];

        for (const { startIndex, endIndex } of matchRanges) {
            if (this.decoratedIndexes.includes(startIndex)) {
                continue;
            }
            const startPosition = document.positionAt(startIndex);
            const endPosition = document.positionAt(endIndex);
            const range = new vscode.Range(startPosition, endPosition);
            const startLine = range.start.line;
            const endLine = range.end.line;

            const lineCount = endLine - startLine + 1;
            const explanationLines = distributeExplanationAcrossLines(explanation, lineCount);

            while (explanationLines.length < lineCount) {
                explanationLines.push(" ");
            }

            const maxLineLength = getMaxLineLength(document, startLine, endLine);

            const borderColor = elementIndex % 2 === 0
                ? new vscode.ThemeColor("editorInfo.foreground")
                : new vscode.ThemeColor("editorHint.foreground");

            const decorations = explanationLines
                .slice(0, lineCount)
                .map((text, i) => {
                    const line = startLine + i;
                    const actualLineLength = document.lineAt(line).text.length;

                    const paddingSize = maxLineLength - actualLineLength + 1;
                    const padding = '\u00A0'.repeat(paddingSize);
                    const paddedText = padding + text;

                    const type = createDecorationType(paddedText, borderColor);

                    const lineRange = new vscode.Range(
                        new vscode.Position(line, actualLineLength),
                        new vscode.Position(line, actualLineLength)
                    );

                    editor.setDecorations(type, [lineRange]);
                    return { type, range: lineRange };
                });

            allDecorations.push(...decorations);
            this.decoratedIndexes.push(startIndex);
        }

        this.decorations.push(...allDecorations);
        if (allDecorations.length > 0) {
            this.decorationEditor = editor;
            this.decorationsVisible = true;
        }
        return allDecorations;
    }
}

module.exports = { DecorationManager };
