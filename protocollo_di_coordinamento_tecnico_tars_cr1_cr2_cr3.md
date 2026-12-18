# PROGETTO ISTA
## ESTENSIONE VS CODE TARS
### Protocollo di Coordinamento Tecnico (CR1, CR2, CR3)
*Contratti dati condivisi, interfacce asincrone e linee guida operative per lo sviluppo parallelo*

| Baseline | Ambito | Stato |
| :--- | :--- | :--- |
| `v0.0.2` (`master`) | CR1 (GUI/UX), CR2 (LLM Locali), CR3 (Refactoring) | Allineamento Pre-Sviluppo |

---

## 1. Obiettivo e Punti di Collisione

Dall'analisi d'impatto validata emerge che le tre Change Request condividono alcuni artefatti critici. Lavorare in parallelo su branch separate senza fissare in anticipo i formati dati e le firme delle funzioni causerebbe conflitti di merge e regressioni silenziose.

| Artefatto | CR Coinvolte | Rischio di Conflitto e Soluzione |
| :--- | :--- | :--- |
| **D2 (`userMind`)** | CR1, CR2, CR3 | Oggi usa le domande testuali come chiavi. Passiamo subito a chiavi JSON fisse gestite da CR1 (con migrazione) e lette da CR2/CR3. |
| **D1 (`tarsConfiguration`)** | CR1, CR2, CR3 | Schema unico che include già sia i campi OpenAI (CR1) sia i campi Ollama (CR2), incapsulato nel servizio di configurazione (CR3). |
| **A08 (`configureTarsCommand.js`)** | CR1, CR2, CR3 | Punto di massima sovrapposizione. CR1 disegna la WebView completa; CR2 fornisce solo l'helper per elencare i modelli Ollama; CR3 separa la persistenza. |
| **A09 (`explainCodeCommand.js`)** | CR1, CR2, CR3 | Oggi invoca le WebView in modo sincrono causando errori al primo avvio. Standardizziamo chiamate asincrone basate su `Promise`. |

---

## 2. I Tre Contratti Tecnici da Congelare

Prima di aprire le branch di sviluppo, ogni sottogruppo adotta le seguenti specifiche come interfaccia immutabile tra i moduli.

### Contratto A - Schema del Profilo Utente (D2: `globalState["userMind"]`)
Sostituisce le vecchie chiavi testuali con identificatori stabili. CR1 implementa il wizard di salvataggio e la funzione di migrazione `migrateUserMind(raw)` dai vecchi profili; CR3 espone il repository; CR2 consuma i campi per costruire il prompt.

```json
{
  "schemaVersion": 1,
  "experience": "Beginner | Intermediate | Expert | Mentor/Professional",
  "role": "Student | Junior Developer | Senior Developer | Researcher",
  "purpose": "To learn a language | To boost productivity | To prepare for an exam or interview | To write cleaner code",
  "explanationStyle": "Short and direct | Detailed and technical",
  "languages": ["JavaScript", "Python"],
  "goal": "Learning new things | Saving time | Better understanding my code | Getting real-time development help",
  "tone": "Friendly | Professional | Neutral"
}
```

### Contratto B - Schema della Configurazione LLM (D1: `globalState["tarsConfiguration"]`)
Unifica la configurazione cloud e locale. La UI di CR1 mostra dinamicamente `apiKey` se `provider === "openai"` oppure `baseUrl` (default `http://localhost:11434`) e il selettore modello se `provider === "ollama"`.

```json
{
  "schemaVersion": 1,
  "provider": "openai | ollama",
  "llmName": "gpt-4.1-nano",
  "baseUrl": "http://localhost:11434",
  "apiKey": ""
}
```

### Contratto C - Firme Asincrone tra WebView e Orchestrazione (A09)
Le funzioni esportate dai comandi di configurazione e profilazione restituiscono una `Promise` che si risolve al salvataggio effettivo dei dati (o a `undefined` se l'utente chiude la scheda), eliminando i crash al primo avvio:

```typescript
async function configureTars(context): Promise<TarsConfiguration | undefined>
async function runTomQuiz(context): Promise<UserMind | undefined>
```

---

## 3. Ripartizione delle Responsabilità per Area

| Sottogruppo | Moduli di Competenza Esclusiva | Regole di Interazione con gli Altri |
| :--- | :--- | :--- |
| **CR1 - GUI & UX** | `tomCommand.js`, `configureTarsCommand.js` (UI), `extensionUtils.js`, `toggleDecorationsCommand.js`, `media/webview/*` | Produce D1 e D2 secondo i contratti A/B. Espone `Promise` su `runTomQuiz` e `configureTars`. |
| **CR2 - LLM Locali** | `llmFactory.js`, `agent.js`, `agentState.js`, `agentUtils.js`, `embeddingsModel.js`, `vectorStore.js`, `cache.js` (chiave modello) | Legge D1 e D2 senza ridefinirne le chiavi. Per popolare i modelli Ollama in A08, fornisce un helper puro `fetchOllamaModels(baseUrl)`. |
| **CR3 - Architettura** | `extension.js`, `extensionConfig.js`, servizi applicativi (`ExplanationService`, `ProfileService`, `ConfigService`), test suite | Incapsula lettura/scrittura di D1 e D2 rispettando gli schemi A/B e invoca con `await` le funzioni UI di CR1. |

---

## 4. Flusso Git e Regole Operative per il Team

1. **Allineamento iniziale su `master`:** creare il file condiviso `docs/contracts.md` su `master` (o concordarne il merge immediato) prima di aprire le branch delle singole CR.
2. **Branch dedicate per CR:** aprire tre branch distinte da `master` aggiornato:
   * `feature/cr1-gui-refactoring`
   * `feature/cr2-local-llm`
   * `feature/cr3-architecture-refactoring`
3. **Isolamento delle risorse UI:** tutti i file CSS/JS delle nuove WebView vanno collocati in `media/webview/` (verificando `.vscodeignore`) per mantenere snelli i file comando in `src/commands/` e ridurre i conflitti.
4. **Commit atomici e tracciabili:** ogni commit deve descrivere prima l'intervento tecnico e riportare tra parentesi quadre l'ID della CR di riferimento (es. `feat(tom): implement multi-step guided wizard [CR1]`).
5. **Ordine consigliato per il merge finale:** integrare su `master` prima CR3 (struttura servizi e test runner), poi CR2 (provider LLM e factory) e infine CR1 (interfaccia grafica completa), eseguendo `npm test` a ogni passaggio.

> **Nota sui difetti preesistenti (Sez. 6.4 Impact Analysis):** durante lo sviluppo ciascun sottogruppo corregge i bug ricadenti nei propri moduli (es. CR1 risolve `ans.length`, reset di `userMind` a `undefined` e azzeramento di `decoratedIndexes`; CR2 corregge `llmType` e chiave di cache; CR3 rimuove codice morto e dipendenze non dichiarate).