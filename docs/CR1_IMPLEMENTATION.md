# CR1 — GUI/UX refactoring

## Scopo e tracciabilità

La CR1 ridisegna le interazioni con TARS senza sostituire la logica di inferenza, la gestione dei provider o il motore RAG. Il lavoro iniziale è integrato con PR #3; la rifinitura di configurazione parte dal master consolidato dopo PR #4 (CR2, commit 0c9d67d).

| Requisito | Implementazione | Verifica |
|---|---|---|
| Profilazione guidata | Wizard a sette passi, avanzamento, risposte obbligatorie, selezione multipla delle lingue | `webviews.test.js`, M01–M02 |
| Revisione e modifica | Riepilogo, modifica mirata, annullamento e salvataggio esplicito | `configurationCommands.test.js`, `webviews.test.js`, M03–M04 |
| Configurazione LLM uniforme | WebView con token di tema, scelta OpenAI/Ollama, elenco modelli, host e contesto, mantenimento chiave, validazione anche lato extension host | `configurationCommands.test.js`, `webviews.test.js`, M05–M08, M15–M16 |
| Accesso intuitivo alle funzioni | TreeView nativa Control Center; status dinamici, accesso alle impostazioni STUB, indicizzazione e pulizia PDF | `controlCenterView.test.js`, M14–M18 |
| Leggibilità e controllo delle spiegazioni | Decorazioni inline, associazione del testo al codice, visibilità specifica dell'editor e protezione da richieste concorrenti di spiegazione | Test di spiegazione e decorazioni, M09–M10 |

## Architettura e compatibilità

- Le WebView risiedono in `src/webviews/` e caricano risorse locali da `media/webview/` con Content Security Policy. Il Control Center è una TreeDataProvider nativa in `src/views/controlCenterView.js`.
- I comandi orchestrano le interazioni; la persistenza continua a essere gestita da ConfigService e ProfileService secondo gli schemi condivisi. La validazione della configurazione è separata in `src/config/configurationValidation.js`. Solo configurazioni valide vengono passate al servizio dal comando.
- L'elenco dei modelli Ollama viene richiesto attraverso `LLMFactory.listModels` della CR2, non direttamente dalla WebView. Il contratto asincrono si conserva: salvataggio risolve la Promise con il dato persistito; annullamento risolve con undefined.
- Non sono necessari nuovi pacchetti o modifiche allo schema dei dati. La chiave OpenAI continua a risiedere in globalState (non SecretStorage), ma non viene inclusa nell'HTML. Il salvataggio Ollama sostituisce la configurazione precedente; la chiave OpenAI viene rimossa.
- L'host Ollama è configurabile anche per OpenAI poiché gli embedding PDF usano Ollama indipendentemente dal provider chat. La modalità STUB è un'impostazione globale/workspace di VS Code e non un terzo provider. Le azioni della Command Palette rimangono disponibili.

## Collaudo e limiti

Il fallback Ollama per una risposta singola non ancorabile viene applicato separatamente a ciascun costrutto analizzato, anche durante l'analisi di un intero file. Non viene esteso a risposte multiple non corrispondenti al sorgente o ad altri provider. I test di regressione sono in `test/unit/ollamaDecorationFallback.test.js`.

Eseguire `npm test` (lint, coverage e test di sistema) e il [piano dei test manuali](system-test-plan.md) sul master finale. I test mock verificano il protocollo WebView e lo stato senza chiamare modelli reali; le prove con Ollama o OpenAI sono distinte e dipendono dall'ambiente. Non registrare come superate prove non eseguite.

La GUI consente di svuotare l'indice RAG, che è in memoria, non la cache delle spiegazioni. Dopo cambi di host o modalità STUB occorre re-indicizzare la documentazione. La cache esistente distingue modello, provider, profilo, codice e modalità STUB; non include l'host, il contesto o la versione dell'indice documentale. Per verificare nuova inferenza usare selezioni non ancora spiegate o un profilo diverso.

Il bundle dist e il pacchetto VSIX si generano in fase di build/distribuzione, senza aggiungere nuovi artefatti generati a Git.
