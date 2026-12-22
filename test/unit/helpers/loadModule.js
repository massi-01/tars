const Module = require("module");
const path = require("path");

const ROOT = path.resolve(__dirname, "../../..");
const SRC = path.join(ROOT, "src") + path.sep;
const ENTRY = path.join(ROOT, "extension.js");

const isAppFile = (file) => Boolean(file) && (file.startsWith(SRC) || file === ENTRY);

/**
 * Loads fresh copies of application modules (no state shared between tests), replacing
 * some of their imports. Only imports made by TARS files are replaced, never those of
 * third-party libraries.
 * @param {string} file - path relative to the repository root
 * @param {object} mocks - { [import string as written in the source]: replacement }
 */
function loadModule(file, mocks) {
    return loadModules([file], mocks)[0];
}

/** Like loadModule, but the returned modules share the same dependencies. */
function loadModules(files, mocks) {
    for (const cached of Object.keys(require.cache)) {
        if (isAppFile(cached)) delete require.cache[cached];
    }

    const originalLoad = Module._load;
    Module._load = function (request, parent, isMain) {
        if (isAppFile(parent?.filename) && Object.hasOwn(mocks, request)) {
            return mocks[request];
        }
        return originalLoad.call(this, request, parent, isMain);
    };
    try {
        return files.map(file => require(path.join(ROOT, file)));
    } finally {
        Module._load = originalLoad;
    }
}

/** In-memory `fs`, so that the explanation cache never touches the disk. */
function createFakeFs(initialContent) {
    const fake = {
        content: initialContent,
        existsSync: () => fake.content !== undefined,
        readFileSync: () => fake.content,
        mkdirSync: () => { },
        rmSync: () => { fake.content = undefined; },
        writeFileSync: (_file, data) => { fake.content = data; }
    };
    return fake;
}

module.exports = { loadModule, loadModules, createFakeFs };
