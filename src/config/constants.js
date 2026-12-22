/** Keys of the data persisted in the VS Code `globalState`. */
const STORAGE_KEYS = {
    CONFIG: 'tarsConfiguration',
    PROFILE: 'userMind'
};

const SCHEMA_VERSION = 1;

const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
const DEFAULT_NUM_CTX = 4096;
const EMBEDDING_MODEL = 'mxbai-embed-large:335m-v1-fp16';

/** Identifiers of the LLM providers known by the LLM factory. */
const LLMType = {
    OPENAI: 'OpenAIModel',
    OLLAMA: 'OllamaModel',
    DEEPSEEK: 'DeepSeek'
};

module.exports = {
    STORAGE_KEYS,
    SCHEMA_VERSION,
    DEFAULT_OLLAMA_URL,
    DEFAULT_NUM_CTX,
    EMBEDDING_MODEL,
    LLMType
};
