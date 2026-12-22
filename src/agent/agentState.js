const { Annotation } = require("@langchain/langgraph");

const agentState = Annotation.Root({
    document: Annotation(),
    inputCode: Annotation(),
    userProfile: Annotation(),
    importedConstructs: Annotation(),
    documentationContext: Annotation(),
    outputString: Annotation(),
    outputStructure: Annotation(),
    syntaxCheckMessage: Annotation(),
    critique: Annotation(),
    modelName: Annotation(),
    llmType: Annotation(),
    maxAttempts: Annotation(),
    currentAttemptNumber: Annotation(),
    llmAPI: Annotation(),
    baseUrl: Annotation(),
    numCtx: Annotation()
});

module.exports = { agentState };
