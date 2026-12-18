const vscode = require('vscode');

/**
 * Normalizes the output structure to always return an array.
 * @param {*} outputStructure
 * @returns {Array}
 */
function normalizeOutputStructure(outputStructure) {
    if (Array.isArray(outputStructure))
        return outputStructure;
    if (outputStructure !== null && outputStructure !== undefined)
        return [outputStructure];
    return [];
}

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
 * @param {string} borderColor
 * @returns {vscode.TextEditorDecorationType}
 */
function createDecorationType(contentText, borderColor) {
    const isDarkTheme =
        vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Dark ||
        vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrast;

    const textColor = isDarkTheme ? 'gray' : 'black';

    return vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        after: {
            contentText: `  ${contentText}`,
            color: textColor,
            fontWeight: "100",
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

function normalizeChar(c) {
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        return ' ';
    }
    return c;
}

function compressWhitespace(str) {
    return str
        .split('')
        .map(normalizeChar)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
}

function findLooseMatchIndex(documentText, matchText) {
    const target = compressWhitespace(matchText);
    const normalizedDoc = compressWhitespace(documentText);
    const indices = [];

    let searchStart = 0;

    while (searchStart < normalizedDoc.length) {
        const semanticIndex = normalizedDoc.indexOf(target, searchStart);
        if (semanticIndex === -1) break;

        let docIndex = 0;
        let normIndex = 0;

        while (docIndex < documentText.length && normIndex < semanticIndex) {
            const normChar = normalizeChar(documentText[docIndex]);
            if (normChar === ' ') {
                while (docIndex < documentText.length && normalizeChar(documentText[docIndex]) === ' ') {
                    docIndex++;
                }
                normIndex++;
            } else {
                docIndex++;
                normIndex++;
            }
        }

        indices.push(docIndex);
        searchStart = semanticIndex + target.length;
    }

    return indices;
}

class DecorationManager {
    constructor() {
        this.decorations = [];
        this.decorationsVisible = true;
        this.decoratedIndexes = [];
    }

    clear(editor = vscode.window.activeTextEditor) {
        if (editor && this.decorations.length > 0) {
            this.decorations.forEach(({ type }) => {
                editor.setDecorations(type, []);
                if (typeof type.dispose === 'function') {
                    type.dispose();
                }
            });
        }
        this.decorations = [];
        this.decoratedIndexes = [];
        this.decorationsVisible = true;
    }

    toggle(editor = vscode.window.activeTextEditor) {
        if (!editor || this.decorations.length === 0) {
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
        const matchIndices = findLooseMatchIndex(document.getText(), matchText);

        if (matchIndices.length === 0) {
            console.warn("⚠️ Match not found for matchText:");
            console.warn(matchText);
            return [];
        }

        const explanation = element["description"];
        const allDecorations = [];

        for (const startIndex of matchIndices) {
            if (this.decoratedIndexes.includes(startIndex)) {
                continue;
            }
            const endIndex = startIndex + matchText.length;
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
                ? "rgb(255, 255, 112)"
                : "rgba(128, 0, 255, 1)";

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
            this.decorationsVisible = true;
        }
        return allDecorations;
    }
}

const defaultDecorationManager = new DecorationManager();

function decorateExplanation(editor, document, element, elementIndex, matchText) {
    return defaultDecorationManager.decorateExplanation(editor, document, element, elementIndex, matchText);
}

module.exports = {
    DecorationManager,
    defaultDecorationManager,
    normalizeOutputStructure,
    getMaxLineLength,
    createDecorationType,
    decorateExplanation,
    extensionState: defaultDecorationManager,
    decoratedIndexes: defaultDecorationManager.decoratedIndexes
};