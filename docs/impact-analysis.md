# TARS — Impact Analysis delle Change Request CR1, CR2, CR3

| | |
|---|---|
| **Progetto** | TARS — estensione VS Code per spiegazioni di codice personalizzate tramite LLM |
| **Versione analizzata** | 0.0.2 (branch `master`, commit `0db0f21`) |
| **Data** | 16/11/2026 |
| **Oggetto** | Analisi d'impatto di CR1 (GUI/UX), CR2 (LLM open-weight locali), CR3 (refactoring architetturale) |

---

## 1. Scopo e metodologia

Il documento individua, per ciascuna change request (CR), gli artefatti del progetto che dovranno essere modificati (o che potrebbero esserlo) e motiva ogni scelta. Seguendo l'approccio classico di impact analysis (Bohner & Arnold), si distinguono:

- **Starting Impact Set (SIS)**: artefatti individuati *direttamente* a partire dalla descrizione della CR, cioè quelli che implementano la funzionalità oggetto della modifica. Sono identificati tramite lettura della CR, del README e del codice (tracciabilità "requisito → componente").
- **Candidate Impact Set (CIS)**: artefatti che *potrebbero* subire modifiche a causa della propagazione (ripple effect) dei cambiamenti del SIS. Si ottiene estendendo il SIS lungo le dipendenze individuate nel paragrafo 2.3. **Il CIS include il SIS**; nelle tabelle si riportano solo gli artefatti *aggiunti* rispetto al SIS, mentre il CIS completo è riassunto alla fine di ogni CR.

Le dipendenze considerate per costruire il CIS sono di quattro tipi:

| Tipo | Significato |
|---|---|
| **C** – Controllo/chiamata | Il modulo A importa (`require`) o invoca funzioni del modulo B. |
| **D** – Dati | A e B condividono una struttura dati (chiavi del `globalState`, formato JSON, file su disco) senza dipendere direttamente l'uno dall'altro. |
| **B** – Build/configurazione | A è un file di build, packaging o configurazione che dipende dalla struttura o dalle dipendenze di B. |
| **T** – Documentazione/test | A documenta o verifica il comportamento di B. |

A ogni artefatto del CIS è associato un livello di **probabilità d'impatto** (Alta / Media / Bassa) per aiutare a stimare lo sforzo. L'**Actual Impact Set (AIS)** potrà essere determinato solo dopo l'implementazione, confrontandolo con il CIS per misurare precisione e recall dell'analisi.

---

## 2. Modello del sistema

### 2.1 Catalogo degli artefatti

| ID | Artefatto | Ruolo |
|---|---|---|
| A01 | [extension.js](../extension.js) | Entry point: `activate()` registra tutti i comandi. |
| A02 | [package.json](../package.json) | Manifest dell'estensione (`contributes.commands`), dipendenze npm, script. |
| A03 | [src/agent/agent.js](../src/agent/agent.js) | Grafo LangGraph (nodi planner, syntaxCheck, critique), costruzione del prompt. |
| A04 | [src/agent/agentState.js](../src/agent/agentState.js) | Schema dello stato dell'agente ed enum `LLMType`. |
| A05 | [src/agent/agentUtils.js](../src/agent/agentUtils.js) | System prompt (planning, critique) e utility di parsing delle risposte. |
| A06 | [src/agent/llmFactory.js](../src/agent/llmFactory.js) | Factory dei modelli LLM; contiene il codice Ollama commentato. |
| A07 | [src/agent/myCustomChatModel.js](../src/agent/myCustomChatModel.js) | Chat model custom basato su Hugging Face Inference (non usato). |
| A08 | [src/commands/configureTarsCommand.js](../src/commands/configureTarsCommand.js) | WebView di configurazione (modello e API key) e sua persistenza. |
| A09 | [src/commands/explainCodeCommand.js](../src/commands/explainCodeCommand.js) | Orchestrazione del comando "Explain Code": config, profilo, RAG, cache, agente, decorazioni. |
| A10 | [src/commands/helpCommand.js](../src/commands/helpCommand.js) | Messaggio di aiuto testuale. |
| A11 | [src/commands/indexProjectDocumentsCommand.js](../src/commands/indexProjectDocumentsCommand.js) | Indicizzazione dei PDF del progetto nel vector store (RAG). |
| A12 | [src/commands/toggleDecorationsCommand.js](../src/commands/toggleDecorationsCommand.js) | Mostra/nasconde le decorazioni inline. |
| A13 | [src/commands/tomCommand.js](../src/commands/tomCommand.js) | Questionario di profilazione (Theory of Mind): WebView, salvataggio, reset, visualizzazione. |
| A14 | [src/config/extensionConfig.js](../src/config/extensionConfig.js) | File vuoto (predisposto per configurazione centralizzata). |
| A15 | [src/utils/cache.js](../src/utils/cache.js) | Cache delle spiegazioni (Map in memoria + file JSON). |
| A16 | [src/utils/constructsRetriever.js](../src/utils/constructsRetriever.js) | Estrazione di funzioni/classi e dei costrutti importati tramite Symbol API. |
| A17 | [src/utils/extensionUtils.js](../src/utils/extensionUtils.js) | Rendering delle spiegazioni come decorazioni e stato globale delle decorazioni. |
| A18 | [src/utils/logger.js](../src/utils/logger.js) | Logger su console. |
| A19 | [src/utils/stringUtils.js](../src/utils/stringUtils.js) | Utility non usata (`findMatches`). |
| A20 | [src/vectorDB/embeddingsModel.js](../src/vectorDB/embeddingsModel.js) | Modello di embedding (già Ollama, `mxbai-embed-large`). |
| A21 | [src/vectorDB/vectorRetriever.js](../src/vectorDB/vectorRetriever.js) | Facade di retrieval per il RAG. |
| A22 | [src/vectorDB/vectorStore.js](../src/vectorDB/vectorStore.js) | `MemoryVectorStore`: inserimento, ricerca per similarità, flush. |
| A23 | [test/extension.test.js](../test/extension.test.js) | Unica suite di test (test segnaposto). |
| A24 | [.vscode-test.mjs](../.vscode-test.mjs) | Configurazione del test runner. |
| A25 | [esbuild.js](../esbuild.js) | Bundling (entry point `./extension.js` → `dist/extension.js`). |
| A26 | [eslint.config.mjs](../eslint.config.mjs) | Regole di linting. |
| A27 | [jsconfig.json](../jsconfig.json) | Type-checking dei file JS. |
| A28 | [.vscodeignore](../.vscodeignore) | File esclusi dal pacchetto `.vsix` (esclude `src/**`, `*.png`). |
| A29 | [README.md](../README.md) | Documentazione utente e panoramica architetturale. |
| A30 | [CHANGELOG.md](../CHANGELOG.md) | Storico delle versioni. |
| A31 | `dist/extension.js` (+ `.map`) | Bundle generato, versionato nel repository. |
| A32 | `misc/tars-0.0.2.vsix` | Pacchetto distribuibile. |
| A33 | `misc/TARS_Survey.xlsx` | Questionario e risultati della valutazione con utenti. |
| A34 | `media/` | Risorse statiche (logo). |
| A35 | `package-lock.json` | Lock delle dipendenze. |

Artefatti di **dati a runtime** (non presenti nel repository, ma parte del sistema):

| ID | Artefatto | Prodotto da → Consumato da |
|---|---|---|
| D1 | `globalState["tarsConfiguration"]` = `{llmName, llmType, apiKey}` | A08 → A09 |
| D2 | `globalState["userMind"]` = `{ "<testo della domanda>": "<risposta>" }` | A13 → A09, A13 |
| D3 | `explanationCache.json` (chiave = SHA-256 di `codice + profilo`) | A15 → A15 (letto da A09) |

### 2.2 Grafo delle dipendenze (import)

```
extension.js (A01)
 ├─ explainCodeCommand (A09) ─┬─ agent (A03) ─┬─ llmFactory (A06) ── agentState (A04)
 │                            │               ├─ agentUtils (A05)
 │                            │               ├─ agentState (A04)
 │                            │               └─ @langchain/openai (ChatOpenAI istanziato direttamente)
 │                            ├─ agentState (A04)            [LLMType]
 │                            ├─ constructsRetriever (A16) ── logger (A18)
 │                            ├─ cache (A15)                 ── D3
 │                            ├─ extensionUtils (A17)
 │                            ├─ tomCommand (A13)            [runTomQuiz]
 │                            ├─ configureTarsCommand (A08)  [configureTars]
 │                            ├─ toggleDecorationsCommand (A12) ── extensionUtils (A17)
 │                            └─ vectorRetriever (A21) ── vectorStore (A22) ── embeddingsModel (A20) ── Ollama
 ├─ tomCommand (A13)            ── D2
 ├─ configureTarsCommand (A08)  ── D1
 ├─ helpCommand (A10)
 ├─ toggleDecorationsCommand (A12)
 ├─ indexProjectDocumentsCommand (A11) ── vectorStore (A22)
 ├─ vectorRetriever (A21)
 └─ vectorStore (A22)

Moduli non raggiungibili da A01 (codice morto): A07 myCustomChatModel, A19 stringUtils, A14 extensionConfig (vuoto)
```

### 2.3 Accoppiamenti rilevanti per l'analisi

1. **Accoppiamento sui dati del profilo (D2).** Le chiavi di `userMind` sono il *testo completo delle domande* (es. `"What is your programming experience level?"`). Le stesse stringhe sono duplicate in A13 (HTML del quiz e `showUserMentalState`, [tomCommand.js:232](../src/commands/tomCommand.js#L232)) e in A09 ([explainCodeCommand.js:52](../src/commands/explainCodeCommand.js#L52)). Modificare anche solo la formulazione di una domanda rompe in modo silenzioso la costruzione del profilo passato all'LLM.
2. **Accoppiamento sui dati di configurazione (D1).** A08 salva sempre `llmType: "openai"` ([configureTarsCommand.js:25](../src/commands/configureTarsCommand.js#L25)), mentre A09 confronta con `"api"` ([explainCodeCommand.js:107](../src/commands/explainCodeCommand.js#L107)): oggi il tipo risulta sempre `OLLAMA`, errore nascosto dal fatto che il planner ignora `llmType`.
3. **Bypass della factory.** Il nodo planner istanzia direttamente `ChatOpenAI` ([agent.js:23](../src/agent/agent.js#L23)); la factory A06 è usata solo dal nodo critique, che però è disattivato nel grafo.
4. **Flusso sincrono presunto.** A09 chiama `configureTars` e `runTomQuiz` e subito dopo legge il `globalState` ([explainCodeCommand.js:36](../src/commands/explainCodeCommand.js#L36), [:47](../src/commands/explainCodeCommand.js#L47)), ma queste funzioni restituiscono il controllo appena aperta la WebView, prima che l'utente risponda: al primo avvio `config`/`userMind` sono `undefined`.
5. **Stato globale mutabile.** `extensionState` e `decoratedIndexes` in A17 sono variabili di modulo condivise; `decoratedIndexes` non viene mai azzerato, quindi una seconda esecuzione sullo stesso file può saltare le decorazioni.
6. **Configurazioni cablate nel codice.** URL di Ollama e nome del modello di embedding ([embeddingsModel.js:5](../src/vectorDB/embeddingsModel.js#L5), [llmFactory.js:72](../src/agent/llmFactory.js#L72)), percorso della cache relativo a `__dirname` ([cache.js:5](../src/utils/cache.js#L5), che nel bundle punta a `dist/`), query di debug cablata nel comando `tars.retrieve` ([extension.js:32](../extension.js#L32)).

---

## 3. CR1 – Refactoring della GUI e miglioramento dell'esperienza utente

**Sintesi.** Redesign delle WebView dell'estensione, in particolare del questionario di profilazione, per un'interfaccia più moderna, guidata (es. wizard passo-passo con avanzamento, validazione delle risposte obbligatorie, riepilogo e modifica del profilo) e più leggibile. La logica di generazione delle spiegazioni resta invariata.

### 3.1 Starting Impact Set (SIS)

| ID | Artefatto | Motivazione |
|---|---|---|
| A13 | `tomCommand.js` | È l'implementazione del questionario oggetto della CR: contiene l'HTML/CSS/JS inline della WebView (`getQuizHtml`), il protocollo dei messaggi (`saveConfig`) e la persistenza delle risposte (`saveAnswer`, `getSavedAnswers`, `flushUserMind`, `showUserMentalState`). Il redesign "guidato" richiede di riscrivere la WebView (navigazione per step, progress bar, validazione: oggi si può salvare un profilo vuoto o parziale) e di correggere il controllo "profilo già configurato" (`ans.length` su un oggetto è sempre `undefined`, [tomCommand.js:10](../src/commands/tomCommand.js#L10)). La visualizzazione del profilo, oggi una notifica testuale, va resa leggibile. |
| A08 | `configureTarsCommand.js` | È l'altra WebView dell'estensione: la CR riguarda "l'interfaccia dell'estensione" nel suo complesso, quindi va uniformata nello stile e nel comportamento. Usa colori cablati (`#1e1e1e`) invece dei token del tema di VS Code, e `alert()` per la validazione. |
| D2 | `globalState["userMind"]` | Il profilo è la struttura dati prodotta dal questionario. Un'interfaccia guidata con domande riformulate, aggiunte o a scelta multipla richiede uno schema con identificatori stabili (es. `experience`, `role`) al posto del testo delle domande, più un numero di versione per la migrazione dei profili già salvati. La CR cita esplicitamente "possibili modifiche alla gestione dello stato e alla persistenza del profilo utente". |
| A02 | `package.json` | Il manifest definisce come l'utente raggiunge l'interfaccia: titoli e categoria dei comandi in `contributes.commands`. Un'esperienza più guidata comporta tipicamente nuovi punti d'accesso (comando "Edit profile", eventuale vista nella sidebar tramite `viewsContainers`/`views`, walkthrough di onboarding tramite `contributes.walkthroughs`). |

### 3.2 Candidate Impact Set (artefatti aggiunti al SIS)

| ID | Artefatto | Dip. | Prob. | Motivazione |
|---|---|---|---|---|
| A09 | `explainCodeCommand.js` | C, D | Alta | Legge D2 usando le stringhe delle domande come chiavi: un nuovo schema del profilo lo rompe. Invoca `runTomQuiz`/`configureTars` presupponendo che restituiscano dati già salvati (§2.3, punto 4): con un flusso guidato occorre che le WebView restituiscano una `Promise` risolta al salvataggio, altrimenti il primo avvio continua a fallire. |
| A01 | `extension.js` | C | Media | Va aggiornato se il redesign introduce nuovi comandi (es. modifica del profilo), un `WebviewViewProvider` per la sidebar o un onboarding automatico al primo avvio. |
| D1 | `globalState["tarsConfiguration"]` | D | Media | Se configurazione e profilazione vengono unificate in un unico wizard di onboarding, lo schema e il momento del salvataggio cambiano. |
| A17 | `extensionUtils.js` | C | Media | Rende le spiegazioni come decorazioni inline, con colori cablati ([extensionUtils.js:130](../src/utils/extensionUtils.js#L130)) e testo grigio/nero in base al tema. Se il miglioramento della leggibilità si estende alle spiegazioni (non solo alle risposte del questionario), è il modulo coinvolto. Il bug di `decoratedIndexes`, mai azzerato, impatta direttamente l'esperienza utente. |
| A12 | `toggleDecorationsCommand.js` | C | Bassa | Dipende dalla struttura di `extensionState` in A17; va aggiornato se cambia la rappresentazione delle decorazioni. |
| A10 | `helpCommand.js` | T | Media | Descrive comandi e flusso di configurazione; deve riflettere i nuovi punti d'accesso. È esso stesso un elemento di UI (notifica) che potrebbe essere rivisto o sostituito da un walkthrough. |
| A05 | `agentUtils.js` | D | Bassa | Il `PLANNING_SYSTEM_PROMPT` fa riferimento ai valori del profilo ("beginner", "experienced", "detailed explanations"). Se il questionario introduce campi o valori nuovi, il prompt va allineato perché il profilo continui a guidare la Perspective Taking. |
| A15 / D3 | `cache.js` / `explanationCache.json` | D | Bassa | La chiave di cache include la stringa del profilo: un cambio di formato invalida tutte le spiegazioni salvate (effetto collaterale accettabile, ma da documentare). |
| A34 | `media/` | B | Alta | Le WebView ridisegnate richiederanno CSS/JS/icone come risorse separate invece dell'HTML inline, caricate tramite `localResourceRoots` e `asWebviewUri`. |
| A28 | `.vscodeignore` | B | Media | Esclude `src/**` e `*.png` dal pacchetto: le risorse delle WebView, se collocate in `src/` o in formato PNG, non verrebbero incluse nel `.vsix`. |
| A25 | `esbuild.js` | B | Bassa | Da modificare solo se gli script delle WebView diventano un bundle separato (secondo entry point). |
| A23, A24 | Test | T | Media | Il protocollo di messaggi WebView ↔ estensione e la persistenza/migrazione del profilo sono nuovi comportamenti da coprire con test. |
| A29, A30 | `README.md`, `CHANGELOG.md` | T | Alta | Il README descrive passo-passo "Configure Tars" e "Theory Of Mind Profiler"; vanno aggiornati istruzioni ed eventuali screenshot. |
| A31, A32 | `dist/`, `.vsix` | B | Alta | Artefatti generati: vanno rigenerati a ogni rilascio. |

**Artefatti esclusi e motivazione.** A03, A04, A06 (l'agente tratta il profilo come una stringa opaca in `userProfile`; il formato della stringa è costruito in A09); A11, A16, A20–A22 (estrazione dei costrutti e RAG non hanno interazione con la UI); A07, A14, A19 (codice morto o vuoto); A33 (il questionario di valutazione non cambia, a meno di pianificare un nuovo studio di usabilità).

**CIS completo CR1** (SIS + aggiunti): A01, A02, A05, A08, A09, A10, A12, A13, A15, A17, A23, A24, A25, A28, A29, A30, A31, A32, A34, D1, D2, D3 — **22 artefatti** (|SIS| = 4).

---

## 4. CR2 – Integrazione di modelli LLM open-weight eseguibili localmente

**Sintesi.** Supporto a modelli open-weight eseguiti localmente (es. tramite Ollama) in alternativa ai modelli OpenAI via API, con relativa configurazione e valutazione di prestazioni e qualità, verificando la compatibilità con i meccanismi di Theory of Mind e RAG.

### 4.1 Starting Impact Set (SIS)

| ID | Artefatto | Motivazione |
|---|---|---|
| A06 | `llmFactory.js` | È il punto previsto per la creazione dei modelli. Il ramo `LLMType.OLLAMA` è commentato ([llmFactory.js:11](../src/agent/llmFactory.js#L11)); `initializeOllamaModel` esiste ma ha URL cablato, messaggi in italiano e usa `node-fetch`, che non è tra le dipendenze dichiarate. Va riattivato e reso configurabile (host, modello, `num_ctx`, timeout). |
| A03 | `agent.js` | Il nodo planner ignora la factory e istanzia `ChatOpenAI` con `apiKey` ([agent.js:23](../src/agent/agent.js#L23)), quindi oggi nessun altro provider è utilizzabile. Usa inoltre `withStructuredOutput(schema, { strict: true })`: con Ollama lo structured output passa per il parametro `format` (JSON schema), con comportamento e affidabilità diversi a seconda del modello; serve gestire i fallback (il nodo `syntaxCheck` e il loop di retry, oggi disattivati, ritornano utili). |
| A04 | `agentState.js` | Contiene l'enum `LLMType` e i campi di stato `modelName`, `llmType`, `llmAPI`. Per un modello locale serve almeno l'endpoint (`baseUrl`) e i parametri di inferenza; `llmAPI` non è più obbligatorio. |
| A08 | `configureTarsCommand.js` | L'interfaccia di configurazione permette solo modelli OpenAI e rende obbligatoria l'API key. Deve permettere di scegliere il provider (cloud/locale), l'host Ollama e il modello (idealmente letto da `GET /api/tags`). Salva sempre `llmType: "openai"`. |
| D1 | `globalState["tarsConfiguration"]` | Lo schema `{llmName, llmType, apiKey}` va esteso (`provider`, `baseUrl`, parametri) e serve una migrazione delle configurazioni esistenti. |
| A09 | `explainCodeCommand.js` | Traduce la configurazione nello stato dell'agente con un mapping errato (`"api"` invece di `"openai"`, [explainCodeCommand.js:107](../src/commands/explainCodeCommand.js#L107)): deve passare correttamente provider ed endpoint. È inoltre il punto in cui si misurano le prestazioni (latenza per costrutto), richieste dalla CR. |
| A02 | `package.json` | Dipendenze: `@langchain/ollama` è già presente, ma `zod` e `node-fetch` (usati) non sono dichiarati. Le impostazioni non sensibili (host Ollama, modello di default) è preferibile esporle in `contributes.configuration`. |

### 4.2 Candidate Impact Set (artefatti aggiunti al SIS)

| ID | Artefatto | Dip. | Prob. | Motivazione |
|---|---|---|---|---|
| A05 | `agentUtils.js` | C | Alta | **Compatibilità con la Theory of Mind.** Il `PLANNING_SYSTEM_PROMPT` è lungo e progettato per GPT-4: modelli locali più piccoli seguono peggio vincoli complessi (preservare esattamente indentazione e testo, adattare il livello di dettaglio al profilo). Possono servire varianti del prompt per modello e un profilo più strutturato. `cleanLLMAnswer` gestisce già i tag `</think>` dei modelli di ragionamento (DeepSeek-R1, Qwen3) e va mantenuto coerente. |
| A20 | `embeddingsModel.js` | D | Alta | **Compatibilità con il RAG.** Usa già Ollama con URL e modello cablati: deve condividere la configurazione dell'host con il chat model. Chat model ed embedding model caricati insieme competono per la memoria (VRAM/RAM). |
| A22 | `vectorStore.js` | C | Media | Recupera 3 chunk per costrutto ([vectorStore.js:30](../src/vectorDB/vectorStore.js#L30)). Con i modelli locali la finestra di contesto effettiva è spesso ridotta (Ollama tronca in silenzio oltre `num_ctx`), quindi il numero e la dimensione dei chunk vanno ricalibrati. |
| A21 | `vectorRetriever.js` | C | Bassa | Facade del retrieval: va toccato solo se cambia l'interfaccia di A22 (es. `k` configurabile). |
| A11 | `indexProjectDocumentsCommand.js` | C | Media | `chunkSize: 512 / chunkOverlap: 200` sono da ricalibrare sul contesto dei modelli locali; manca la gestione esplicita dell'errore "Ollama non in esecuzione" (oggi `showErrorMessage(error)` riceve un oggetto, non una stringa). |
| A16 | `constructsRetriever.js` | D | Media | Il codice dei costrutti importati viene inserito integralmente nel prompt: con contesti ridotti serve un budget di token e un troncamento. |
| A17 | `extensionUtils.js` | D | Media | `decorateExplanation` richiede che il campo `text` restituito dall'LLM coincida (a meno degli spazi) con il codice sorgente. I modelli locali sono meno fedeli nella riproduzione: aumenteranno i casi "No match found" e potrebbe servire un matching più tollerante. |
| A15 / D3 | `cache.js` / cache | D | Alta | La chiave di cache è `codice + profilo` e **non include il modello**: una spiegazione generata da GPT-4o verrebbe restituita anche dopo il passaggio a un modello locale, invalidando i confronti di qualità richiesti dalla CR. Va aggiunto l'identificativo provider/modello alla chiave. |
| A07 | `myCustomChatModel.js` | C | Bassa | Implementa un accesso a modelli open-weight via Hugging Face Inference (remoto, non locale). Va deciso se integrarlo nella factory come provider aggiuntivo o rimuoverlo; dipende da `dotenv` e da un file `.env`. |
| A01 | `extension.js` | C | Bassa | Va toccato solo se si aggiungono comandi di supporto (es. verifica stato di Ollama, download del modello). |
| A10 | `helpCommand.js` | T | Media | Il testo cita esplicitamente "API key"; va aggiornato per descrivere anche la modalità locale. |
| A23, A24 | Test | T | Alta | Servono test della factory per provider (con modelli fittizi) e test di robustezza del parsing con output non conformi. |
| A33 | Valutazione (`misc/`) | T | Alta | La CR richiede valutazioni di prestazioni e qualità: servono nuovi artefatti di valutazione (dataset di snippet, risultati per modello: latenza, tasso di JSON validi, tasso di match, giudizio di qualità) confrontabili con la baseline del survey esistente. |
| A29, A30 | `README.md`, `CHANGELOG.md` | T | Alta | Il README presenta TARS come basato su "API-powered cloud models" e la configurazione chiede la chiave OpenAI: vanno aggiunti prerequisiti (installazione Ollama, `ollama pull`, requisiti hardware) e istruzioni. |
| A31, A32 | `dist/`, `.vsix` | B | Alta | Artefatti generati da rigenerare. |
| A35 | `package-lock.json` | B | Alta | Cambia con l'aggiornamento delle dipendenze. |

**Artefatti esclusi e motivazione.** A13 (il questionario produce il profilo ma non dipende dal modello; la compatibilità con la ToM si verifica e si gestisce in A05 e A09, dove il profilo diventa prompt); A12, A18, A19, A14 (nessuna relazione con il provider LLM); A25 (`@langchain/ollama` è già incluso nel bundle tramite A20, quindi il bundling non cambia); A28, A34 (nessuna nuova risorsa da impacchettare).

**CIS completo CR2** (SIS + aggiunti): A01, A02, A03, A04, A05, A06, A07, A08, A09, A10, A11, A15, A16, A17, A20, A21, A22, A23, A24, A29, A30, A31, A32, A33, A35, D1, D3 — **27 artefatti** (|SIS| = 7).

---

## 5. CR3 – Refactoring dell'architettura e del codice sorgente

**Sintesi.** Riorganizzazione del codice per separare le responsabilità di interfaccia, profilazione utente, interazione con gli LLM e RAG, ridurre le dipendenze tra moduli e renderli testabili, senza nuove funzionalità visibili.

### 5.1 Starting Impact Set (SIS)

La CR nomina esplicitamente quattro aree (UI, profilazione, LLM, RAG); il SIS contiene i moduli che le implementano e che violano oggi la separazione delle responsabilità.

| ID | Artefatto | Area | Motivazione |
|---|---|---|---|
| A09 | `explainCodeCommand.js` | Orchestrazione | È il componente più accoppiato del sistema (importa 9 moduli interni): in un'unica funzione recupera la configurazione, costruisce il profilo, estrae i costrutti, interroga il RAG, gestisce la cache, invoca l'agente e disegna le decorazioni. Va scomposto in un servizio applicativo (es. `ExplanationService`) con dipendenze iniettate e un comando sottile. |
| A13 | `tomCommand.js` | UI + Profilazione | Mescola presentazione (HTML inline), persistenza (`globalState`) e formattazione del profilo, duplicata in A09. Va separato in vista WebView e `ProfileService`/repository del profilo. |
| A08 | `configureTarsCommand.js` | UI + Config | Stessa commistione tra WebView e persistenza della configurazione; la lettura della configurazione va centralizzata. |
| A03 | `agent.js` | LLM | I nodi del grafo dipendono da `vscode` (`showErrorMessage`, `showInformationMessage`), quindi l'agente non è testabile fuori da VS Code; istanzia direttamente il modello (bypass della factory); contiene nodi e archi commentati e log di debug. |
| A06 | `llmFactory.js` | LLM | Chiama le API di VS Code dalla factory, contiene codice commentato e logica Ollama non raggiungibile. Va trasformato in un'astrazione di provider (interfaccia comune + implementazioni). |
| A04 | `agentState.js` | LLM | Ospita sia lo schema di stato dell'agente sia l'enum `LLMType`, che riguarda la configurazione dei provider. |
| A05 | `agentUtils.js` | LLM | Contiene insieme prompt e utility generiche; esporta funzioni inutilizzate (`formatTemplate`). I prompt vanno isolati (es. `prompts/`). |
| A20, A21, A22 | `embeddingsModel.js`, `vectorRetriever.js`, `vectorStore.js` | RAG | Singleton a livello di modulo con configurazione cablata, istanziati al momento dell'import (rendono impossibile il mocking nei test). Il retriever `retriever` in A22 è creato ma non usato. Vanno riuniti in un servizio RAG configurabile. |
| A17 | `extensionUtils.js` | UI (editor) | Unisce rendering delle decorazioni e stato globale mutabile (`extensionState`, `decoratedIndexes`) esportato e modificato da più moduli. Contiene funzioni inutilizzate (`getMaxLineLength`). |
| A15 | `cache.js` | Persistenza | Esegue I/O sincrono all'import e salva in `__dirname` (nel bundle: dentro `dist/` dell'estensione installata); va reso un componente iniettabile che usa `context.globalStorageUri`. |
| A01 | `extension.js` | Composition root | Dovrà diventare il punto di composizione delle dipendenze. Registra comandi di debug (`tars.retrieve` con query cablata, `tars.flushDB`) da rimuovere o isolare. |
| A14 | `extensionConfig.js` | Config | File vuoto, destinato a diventare il modulo di configurazione centralizzato. |
| A07, A19 | `myCustomChatModel.js`, `stringUtils.js` | — | Codice morto (non raggiungibile da A01): da rimuovere o, nel caso di A07, ricollocare come provider. |

### 5.2 Candidate Impact Set (artefatti aggiunti al SIS)

| ID | Artefatto | Dip. | Prob. | Motivazione |
|---|---|---|---|---|
| A12 | `toggleDecorationsCommand.js` | C | Alta | Importa e modifica `extensionState` di A17: cambia con l'incapsulamento dello stato. |
| A11 | `indexProjectDocumentsCommand.js` | C | Alta | Usa direttamente `addDocuments` di A22: cambia con l'introduzione del servizio RAG. |
| A16 | `constructsRetriever.js` | C | Media | Dipende da A18 e dalle API `vscode`; contiene molti `console.log` di debug. La logica pura (`extractImports`, `extractPythonMainBlock`) può essere separata per renderla testabile. |
| A18 | `logger.js` | C | Media | Con il refactoring il logging andrebbe indirizzato a un `OutputChannel` di VS Code e iniettato; cambiano tutti i suoi utilizzatori (A03, A06, A16). |
| A10 | `helpCommand.js` | C, T | Bassa | Va aggiornato se l'insieme dei comandi cambia (es. rimozione dei comandi di debug). |
| D1, D2, D3 | Dati persistiti | D | Media | Spostare la persistenza in repository dedicati e introdurre chiavi stabili richiede la compatibilità all'indietro o la migrazione dei dati già salvati dagli utenti. La cache cambia percorso. |
| A02 | `package.json` | B | Alta | Rimozione delle dipendenze inutilizzate (`chromadb`, `ioredis`, `tslab`, `@xenova/transformers`, `@huggingface/transformers`, più `dotenv` e `@huggingface/inference` se A07 viene eliminato); aggiunta di quelle usate ma non dichiarate (`zod`, `node-fetch`, `@langchain/textsplitters`); rimozione dei comandi di debug da `contributes.commands`; script per test unitari. |
| A35 | `package-lock.json` | B | Alta | Conseguenza diretta delle modifiche alle dipendenze. |
| A25 | `esbuild.js` | B | Media | L'entry point `./extension.js` cambia se viene spostato in `src/`. |
| A26, A27 | `eslint.config.mjs`, `jsconfig.json` | B | Media | Regole più restrittive (es. `no-unused-vars` come errore) e type-checking mirato servono a mantenere la qualità ottenuta; i percorsi cambiano con la nuova struttura. |
| A28 | `.vscodeignore` | B | Bassa | Da rivedere se la nuova struttura delle cartelle introduce risorse non JS da includere nel pacchetto. |
| A23, A24 | Test | T | Alta | Uno degli obiettivi della CR è la testabilità: si prevede una suite di unit test (moduli senza dipendenza da `vscode`) separata dai test di integrazione, con relativa configurazione del runner. |
| A29, A30 | `README.md`, `CHANGELOG.md` | T | Media | La sezione "Architecture Overview" va allineata alla nuova struttura dei moduli. |
| A31, A32 | `dist/`, `.vsix` | B | Alta | Artefatti generati da rigenerare. |

**Artefatti esclusi e motivazione.** A33 (nessun cambiamento funzionale: la valutazione esistente resta valida; si raccomanda però un test di regressione sulle spiegazioni prodotte); A34 (nessuna risorsa grafica coinvolta).

**CIS completo CR3** (SIS + aggiunti): A01–A32, A35, D1, D2, D3 — **36 artefatti** (|SIS| = 16). L'ampiezza del CIS è attesa per un refactoring architetturale: quasi ogni modulo dipende da almeno un componente ristrutturato.

---

## 6. Vista d'insieme

### 6.1 Matrice artefatti × change request

Legenda: **S** = nel SIS, **C** = nel CIS (aggiunto per propagazione), — = non impattato.

| ID | Artefatto | CR1 | CR2 | CR3 |
|---|---|:-:|:-:|:-:|
| A01 | extension.js | C | C | S |
| A02 | package.json | S | S | C |
| A03 | agent.js | — | S | S |
| A04 | agentState.js | — | S | S |
| A05 | agentUtils.js | C | C | S |
| A06 | llmFactory.js | — | S | S |
| A07 | myCustomChatModel.js | — | C | S |
| A08 | configureTarsCommand.js | S | S | S |
| A09 | explainCodeCommand.js | C | S | S |
| A10 | helpCommand.js | C | C | C |
| A11 | indexProjectDocumentsCommand.js | — | C | C |
| A12 | toggleDecorationsCommand.js | C | — | C |
| A13 | tomCommand.js | S | — | S |
| A14 | extensionConfig.js | — | — | S |
| A15 | cache.js | C | C | S |
| A16 | constructsRetriever.js | — | C | C |
| A17 | extensionUtils.js | C | C | S |
| A18 | logger.js | — | — | C |
| A19 | stringUtils.js | — | — | S |
| A20 | embeddingsModel.js | — | C | S |
| A21 | vectorRetriever.js | — | C | S |
| A22 | vectorStore.js | — | C | S |
| A23 | extension.test.js | C | C | C |
| A24 | .vscode-test.mjs | C | C | C |
| A25 | esbuild.js | C | — | C |
| A26 | eslint.config.mjs | — | — | C |
| A27 | jsconfig.json | — | — | C |
| A28 | .vscodeignore | C | — | C |
| A29 | README.md | C | C | C |
| A30 | CHANGELOG.md | C | C | C |
| A31 | dist/extension.js | C | C | C |
| A32 | tars-0.0.2.vsix | C | C | C |
| A33 | TARS_Survey.xlsx / valutazione | — | C | — |
| A34 | media/ | C | — | — |
| A35 | package-lock.json | — | C | C |
| D1 | tarsConfiguration | C | S | C |
| D2 | userMind | S | — | C |
| D3 | explanationCache.json | C | C | C |
| | **\|SIS\|** | **4** | **7** | **16** |
| | **\|CIS\|** (SIS incluso) | **22** | **27** | **36** |

### 6.2 Artefatti critici e interazioni tra le CR

- **A08 `configureTarsCommand.js`** è nel SIS di tutte e tre le CR: è il punto di maggiore conflitto. CR1 lo ridisegna, CR2 ne cambia contenuto e schema dati, CR3 ne separa vista e persistenza.
- **A09 `explainCodeCommand.js`** è il nodo con più dipendenze uscenti: qualsiasi modifica a configurazione, profilo, agente, RAG o rendering si propaga su di esso.
- **D1 e D2** sono i principali canali di accoppiamento implicito (§2.3): senza uno schema con chiavi stabili, CR1 e CR2 rischiano regressioni silenziose.
- **A15 `cache.js`**: le modifiche al profilo (CR1) e al modello (CR2) alterano la semantica della chiave di cache.

### 6.3 Ordine di implementazione raccomandato

1. **CR3 per prima.** Introduce l'astrazione dei provider LLM, i servizi di profilo/configurazione/RAG e una base di test: riduce il CIS di CR2 (le modifiche si concentrano in una nuova implementazione del provider) e di CR1 (la UI agisce solo tramite i servizi, senza toccare A09).
2. **CR2.** Si appoggia alla factory e alla configurazione centralizzata; la UI di configurazione viene estesa in modo minimale, lasciando il redesign a CR1.
3. **CR1.** Ridisegna le WebView quando schema dati e opzioni di configurazione (incluso il provider locale) sono stabili, evitando di rifare due volte la stessa interfaccia.

Se l'ordine non può essere rispettato, occorre almeno concordare in anticipo il nuovo schema di D1 e D2, condiviso dalle tre CR.

### 6.4 Difetti esistenti emersi durante l'analisi

Non sono oggetto delle CR, ma ricadono negli impact set e conviene correggerli contestualmente:

| Difetto | Artefatto | CR che lo coinvolge |
|---|---|---|
| `runTomQuiz` controlla `ans.length` su un oggetto: il messaggio "profilo già configurato" non viene mai mostrato. | A13 | CR1, CR3 |
| `flushUserMind` salva `{}`, che in A09 non risulta "assente" (`!userMind` è falso): dopo il reset il quiz non viene riproposto e il profilo è vuoto. | A13, A09 | CR1 |
| Al primo avvio A09 legge `config`/`userMind` prima che l'utente risponda alle WebView → `TypeError` su `config.llmName`. | A09 | CR1, CR3 |
| Mapping `llmType` incoerente (`"openai"` salvato, `"api"` atteso). | A08, A09 | CR2 |
| Il planner ignora la factory e il provider configurato. | A03 | CR2, CR3 |
| `decoratedIndexes` non viene mai azzerato. | A17 | CR1, CR3 |
| La chiave di cache non include il modello. | A15 | CR2 |
| Import `@langchain/OpenAI` con maiuscole (il pacchetto è `@langchain/openai`): funziona solo su file system case-insensitive. | A03, A06 | CR2, CR3 |
| Dipendenze usate ma non dichiarate (`zod`, `node-fetch`, `@langchain/textsplitters`). | A02 | CR2, CR3 |
