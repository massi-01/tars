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

> ℹ️ The `.vsix` file is precompiled, so you don't need to run `npm install` or `npm run compile`.

---

### 2. Configure Tars

Open the **Command Palette** (`F1`, `Ctrl+Shift+P`, or `Cmd+Shift+P`) and run the command:

> ⚙️ **`Configure Tars`**

You will be prompted to provide the following information:

1. **Provider**: Choose OpenAI or Ollama.
2. **OpenAI**: Select a model and provide your API key.
3. **Ollama**: Start Ollama, enter its host (default `http://localhost:11434`) and the model name. Use **Refresh installed models** to see available models; if the selected model is not installed, TARS downloads it the first time you request an explanation.

> 💡 You can rerun `Configure Tars` at any time to change these settings.

> ℹ️ Ollama must be installed and running on the configured host. Local model memory and speed requirements depend on the model you choose.

---

#### ✅ Main Commands

To actually use TARS, run the following commands:

- `TARS: Theory Of Mind Profiler`  
  → Starts a short quiz to personalize explanations based on your mental model.

- `TARS: Explain Code`  
  → Analyzes and explains the selected code based on your profile.

#### 🔧 Utility Commands

- `TARS: Flush Tars State`  
  → Clears all stored user profiling (useful to re-run the quiz or reset state).

- `TARS: Log User Mind`  
  → Logs the current profiling data to the console (for debugging).

#### 🧪 Stub Mode (no API key, no Ollama)

To check that the whole pipeline works without an OpenAI API key or a local Ollama instance, enable the setting **`tars.stubMode`** (Settings → search "TARS", or add `"tars.stubMode": true` to `settings.json`).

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
