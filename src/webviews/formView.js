const vscode = require('vscode');

/**
 * Opens a WebView containing a form. Styles and scripts are served from media/webview.
 * Views only deal with presentation: data is saved by the `onSubmit` callback.
 * @param {object} options
 * @param {vscode.Uri} options.extensionUri
 * @param {string} options.viewType
 * @param {string} options.title
 * @param {vscode.ViewColumn} options.column
 * @param {string} options.assetName - name (without extension) of the .css and .js files of the view
 * @param {string} options.body - HTML of the page body
 * @param {string} options.messageType - type of the message posted by the script on save
 * @param {(value: any) => Promise<any>} options.onSubmit
 * @param {(message: any, webview: vscode.Webview) => Promise<void>} [options.onMessage]
 * @param {boolean} [options.keepOpenOnSubmitError] - allow correction and retry
 * @returns {Promise<any>} the result of `onSubmit`, or undefined if the view is closed without saving
 */
function openFormView({ extensionUri, viewType, title, column, assetName, body, messageType, onSubmit, onMessage, keepOpenOnSubmitError = false }) {
    const mediaRoot = vscode.Uri.joinPath(extensionUri, 'media', 'webview');
    const panel = vscode.window.createWebviewPanel(viewType, title, column, {
        enableScripts: true,
        localResourceRoots: [mediaRoot]
    });
    const assetUri = (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, file));
    const csp = `default-src 'none'; style-src ${panel.webview.cspSource}; script-src ${panel.webview.cspSource}`;

    panel.webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="${csp}">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <link rel="stylesheet" href="${assetUri(`${assetName}.css`)}">
</head>
<body>
${body}
    <script src="${assetUri(`${assetName}.js`)}"></script>
</body>
</html>`;

    return new Promise((resolve, reject) => {
        let submitted = false;
        let closed = false;

        panel.webview.onDidReceiveMessage(async (message) => {
            if (submitted || closed) return;
            if (message?.type === 'cancelForm') {
                panel.dispose();
                return;
            }
            if (message?.type === messageType) {
                submitted = true;
                try {
                    resolve(await onSubmit(message.value));
                } catch (error) {
                    if (keepOpenOnSubmitError) {
                        submitted = false;
                        if (closed) resolve(undefined);
                        else await panel.webview.postMessage({
                            type: `${messageType}Error`,
                            message: error.message
                        });
                        return;
                    }
                    reject(error);
                }
                panel.dispose();
                return;
            }
            if (onMessage) {
                try {
                    await onMessage(message, panel.webview);
                } catch (error) {
                    await panel.webview.postMessage({
                        type: `${message?.type}Error`,
                        message: error.message
                    });
                }
            }
        });

        panel.onDidDispose(() => {
            closed = true;
            if (!submitted) resolve(undefined);
        });
    });
}

module.exports = { openFormView };
