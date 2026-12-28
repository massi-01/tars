# 🧠 TARS — Intelligent Code Explanations for VS Code

**TARS** is a Visual Studio Code extension that provides real-time, developer-personalized explanations of your code, powered by **LLM Agents** built with [LangGraph](https://www.langgraph.dev/). It supports OpenAI models and local models served by [Ollama](https://ollama.com/).

It integrates cutting-edge concepts like **Self-Refinement**, **Theory of Mind**, and **Perspective Taking**, allowing you to receive **accurate, personalized, and visually contextualized explanations** — with cloud or local models.

---

## ✨ Features

- ⚙️ **Real-Time Code Explanation**  
  Automatically analyzes and explains functions, classes, and logical blocks in natural language.

- 🧠 **Theory of Mind + Perspective Taking**  
  TARS adapts its explanations to your **experience level, goals, and preferences**. This includes a form of **Perspective Taking**, where the agent reasons based on your mental profile to communicate effectively.

- 🔁 **Self-Refinement Mechanism**  
  Before giving you an answer, the agent refines its own output using LangGraph’s stateful multi-step reasoning.

- 🖼️ **Visual Inline Explanations**  
  Explanations appear next to the code as editor decorations, making them intuitive and non-intrusive.

---


## 🚀 Getting Started

### 0. Preliminary Requirements

Please ensure you are using a version of Visual Studio Code that is compatible with the extension.

- **Minimum supported VS Code version:** `1.97.0`
- Using an older version may cause compatibility issues or prevent the extension from working correctly.

It is recommended to keep VS Code updated to the latest stable release for the best experience and full feature support.


### 1. Install the Extension

Open the VS Code command palette (`F1` or `Ctrl+Shift+P` on Windows/Linux, `Cmd+Shift+P` on macOS) and search for:

> **`Extensions: Install from VSIX`**

Then select the `.vsix` file provided in the **Releases** section of the repository.

> Use a VSIX built from the intended release; older packaged versions do not contain the new interface. To build the current source, run `npm ci` and `npx @vscode/vsce package` from the repository root. For development, run `npm ci` and press F5 (which compiles the extension).

---

### 2. Open the TARS Control Center

Click the TARS icon in the VS Code Activity Bar. The Control Center gives you access to all main tasks without opening the Command Palette.

| Action | Purpose |
|---|---|
| My profile | Complete the seven-question wizard; review saved answers and edit a single preference. Multiple programming languages can be selected. |
| AI configuration | Choose OpenAI or Ollama and configure the model and host. The saved provider and model are displayed in the sidebar. |
| Execution mode | Open VS Code settings for `tars.stubMode`; switch between real inference and offline simulation. |
| Generate explanations | Explain the selected code or the active file. On first use, TARS requests any missing configuration and profile in real mode. |
| Show / hide explanations | Hide or restore existing explanations in the active editor without new inference. |
| Index PDF documentation | Index PDFs in the open workspace for retrieval-augmented explanations (RAG). |
| Clear PDF index | Clear the in-memory document index without deleting PDFs. |
| Help | Open the quick guide. |

### 3. Configure the AI provider

From **AI configuration**, choose:

- **OpenAI**: select a model, enter your API key and save. When editing an existing OpenAI configuration, leave the key field blank to retain the saved key. The key is never rendered in the WebView; it remains in VS Code global state as in the original storage contract.
- **Ollama**: start Ollama on the configured host (default `http://localhost:11434`). Click **Refresh installed models** and select a model, or enter its exact name manually. If it is not installed, TARS downloads it on the first explanation request. Configure the context window (minimum 512 tokens, default 4096) according to available memory.

The **Ollama Host** field is available for both providers because PDF embeddings use Ollama even when OpenAI generates the explanations. Saving a configuration does not test the connection. Switching to Ollama replaces the OpenAI configuration, including its API key. Cancel or close the tab to discard unsaved changes.

After changing the Ollama host or switching STUB mode, clear the PDF index and index again. The index is held in memory; clearing it does not clear the explanation cache. For a fresh inference while testing RAG, use a previously unexplained code selection or a different profile.

All existing commands remain accessible through the Command Palette, including `Flush Tars State` (reset profile), `Flush Tars Config` (reset AI configuration), `Log User Mind` and `Show Tars Config` (masked key in the TARS output channel).

#### 🧪 Stub Mode (no API key, no Ollama)

To check that the whole pipeline works without an OpenAI API key or a local Ollama instance, click **Execution mode** in the Control Center and enable **`tars.stubMode`** (or add `"tars.stubMode": true` to `settings.json`).

In stub mode:
- the LLM is replaced by a deterministic stub (`src/stubs/stubChatModel.js`) that splits the code into blocks and returns explanations tagged `[STUB n/m]`, adapted to the user profile (experience, style, tone) and reporting whether RAG context and imported constructs were received;
- the embedding model is replaced by a bag-of-words stub (`src/stubs/stubEmbeddings.js`), so `Index Project` and retrieval work offline;
- the configuration step is optional, and stub explanations are cached separately from real ones.

Complete the Theory of Mind quiz (`TARS: Theory Of Mind Profiler`) before running `Explain Code` to see the explanations adapt to your profile; otherwise a default profile is used. After toggling stub mode, run `Flush DB` before re-indexing, since the two embedding models are not compatible.

---

## 🧪 Testing

| Command | What it runs |
|---|---|
| `npm test` | Linter, unit tests with coverage (minimum 80%) and system tests |
| `npm run test:unit` | Unit tests only, in plain Node with a mocked `vscode` module (`test/unit`) |
| `npm run test:system` | System tests: the extension runs in a real VS Code on the sample project in `test/system/workspace` |

The manual system tests (WebViews, real LLM, packaging) are described in [docs/system-test-plan.md](docs/system-test-plan.md).
Starting the extension with F5 runs `npm: compile` first, producing an unminified development bundle with source maps in the ignored `dist/` directory.

---

## 🧠 What is Theory of Mind + Perspective Taking?

TARS uses a **Theory of Mind (ToM)** mechanism to model you as a user:  
Your experience level, learning goals, preferred tone, and more are captured through an initial quiz.  
Then, using **Perspective Taking**, the LLM adjusts its explanations as if it were reasoning from your point of view — just like a good teacher would.

---

## 🏗️ Architecture Overview

- 🔍 **Code Construct Parser** — Extracts functions, classes, and logical blocks using VS Code Symbol API. Also supports multi-file links in your codebase!
- 🔄 **LangGraph Agent** — Powers the self-refining loop and perspective-aware reasoning.  
- 🧠 **ToM Profiler** — Captures your mental state and injects it into agent prompts.  
- 🎯 **Decorator Engine** — Renders inline visual explanations as you code.

#### Source code structure

| Path | Responsibility |
|---|---|
| `extension.js` | Composition root: creates the services and registers the commands |
| `src/commands/` | One module per command: interaction with VS Code, no business logic |
| `src/webviews/` | Configuration form and profile quiz (HTML structure), without persistence |
| `src/views/` | Native TARS Control Center and editor-aware actions |
| `media/webview/` | Styles (CSS) and browser scripts (JS) of the WebViews |
| `src/services/` | Configuration, user profile, cache, RAG and explanations, independent from VS Code |
| `src/agent/` | LangGraph agent, prompts and LLM factory; one module per provider in `providers/` |
| `src/vectorDB/` | Embedding model |
| `src/config/` | Shared constants and VS Code settings |
| `src/stubs/` | Fake LLM and embeddings used by stub mode |
| `src/utils/` | Construct parser, editor decorations, logger |

---

### Additional Resources

The repository includes additional project and evaluation material:

- `survey/`  
  In `/misc`, contains the survey questions and collected answers used during the evaluation phase.

- [CR2 implementation](docs/CR2_IMPLEMENTATION.md)
  Documents the Ollama integration, RAG workflow, tests and local measurements.

- [CR2 evaluation](docs/cr2-ollama-evaluation.md)
  Records the preliminary results and the remaining OpenAI/survey comparison.

---

## 📄 License

MIT © 2025 — Created by [Leopoldo Todisco](https://github.com/leotodisco)

---

## 🤝 Contributing

Pull requests, suggestions, and contributions are welcome.  
Feel free to open issues to propose ideas or report bugs!
