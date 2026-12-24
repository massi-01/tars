const vscode = require("vscode");
const { DirectoryLoader } = require("langchain/document_loaders/fs/directory");
const { PDFLoader } = require("@langchain/community/document_loaders/fs/pdf");
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");
const { logger } = require("../utils/logger");
const { performance } = require("perf_hooks");

async function indexProjectCommand({ ragService }) {
    const rootPath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || ".";
    return vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Indexing project PDFs",
        cancellable: false
    }, async (progress) => {
        let currentPhase = "PDF loading";
        try {
            progress.report({ message: "Reading PDF files..." });
            logger.info("retriever", `Starting PDF scan in ${rootPath}.`);
            const directoryLoader = new DirectoryLoader(rootPath, {
                ".pdf": (filePath) => new PDFLoader(filePath, { parsedItemSeparator: "" }),
            });

            const readStartedAt = performance.now();
            const directoryDocs = await directoryLoader.load();
            logger.info(
                "retriever",
                `PDF scan completed in ${Math.round(performance.now() - readStartedAt)} ms; extracted ${directoryDocs.length} page(s).`
            );
            if (!directoryDocs.length) {
                logger.warn("retriever", "No PDF pages were extracted from the workspace.");
                vscode.window.showWarningMessage("No PDF documents found.");
                return;
            }

            currentPhase = "text splitting";
            progress.report({ message: `Splitting ${directoryDocs.length} PDF page(s)...` });
            const textSplitter = new RecursiveCharacterTextSplitter({
                chunkSize: 512,
                chunkOverlap: 200,
                separators: ["\n\n", "\n", " ", ""],
            });

            const splitDocs = await textSplitter.splitDocuments(directoryDocs, { appendChunkOverlapHeader: true });
            const cleanedDocs = splitDocs
                .map(doc => ({ ...doc, pageContent: doc.pageContent.replace(/\s+/g, ' ').trim() }))
                .filter(doc => doc.pageContent.length > 0);

            logger.info(
                "retriever",
                `Prepared ${cleanedDocs.length} non-empty text chunk(s) from ${directoryDocs.length} PDF page(s).`
            );
            if (!cleanedDocs.length) {
                vscode.window.showWarningMessage("PDF files were found, but no readable text was extracted.");
                return;
            }

            currentPhase = "embedding generation";
            progress.report({ message: `Creating embeddings for ${cleanedDocs.length} text chunk(s)...` });
            const embeddingStartedAt = performance.now();
            logger.info("retriever", `Starting embedding generation for ${cleanedDocs.length} text chunk(s).`);
            const heartbeat = setInterval(() => {
                const elapsedMs = Math.round(performance.now() - embeddingStartedAt);
                progress.report({
                    message: `Still creating embeddings for ${cleanedDocs.length} text chunk(s) (${Math.round(elapsedMs / 1000)} s)...`
                });
                logger.info(
                    "retriever",
                    `Embedding generation still running for ${cleanedDocs.length} text chunk(s) after ${elapsedMs} ms.`
                );
            }, 15000);
            try {
                await ragService.addDocuments(cleanedDocs);
            } finally {
                clearInterval(heartbeat);
            }
            const embeddingDurationMs = Math.round(performance.now() - embeddingStartedAt);
            logger.info(
                "retriever",
                `Embedding generation completed in ${embeddingDurationMs} ms for ${cleanedDocs.length} text chunk(s).`
            );
            currentPhase = "complete";
            progress.report({ message: `Indexed ${cleanedDocs.length} text chunk(s).` });
            vscode.window.showInformationMessage("Project Completely Indexed");
        } catch (error) {
            logger.error("retriever", `Project indexing failed during ${currentPhase}: ${error.message}`);
            vscode.window.showErrorMessage(`Project indexing failed during ${currentPhase}: ${error.message}`);
        }
    });
}

module.exports = {
    indexProjectCommand
};