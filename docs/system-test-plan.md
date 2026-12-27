# TARS — Piano dei test di sistema

| | |
|---|---|
| **Versione** | branch `feature/cr3-foundation` |
| **Ambito** | Estensione completa, eseguita in VS Code |

I test di sistema verificano TARS dal punto di vista dell'utente: l'estensione compilata (`dist/`) gira in un VS Code reale e viene usata tramite i suoi comandi. Si dividono in:

- **automatici**, in `test/system/`, eseguiti con `npm run test:system` (inclusi in `npm test`);
- **manuali**, descritti in questo documento, per ciò che un test automatico non può fare: cliccare nelle WebView, giudicare l'aspetto grafico, usare un LLM reale.

Dopo ogni merge su `master` vanno rieseguiti entrambi: fanno anche da test di regressione per CR1, CR2 e CR3.

## 1. Test automatici

Girano sul progetto di esempio `test/system/workspace`, in modalità stub: non servono API key né Ollama.

| File | Scenario | Cosa verifica |
|---|---|---|
| `smoke.test.js` | Installazione | Modalità stub spenta di default; tutti i comandi registrati; le due WebView si aprono e si chiudono senza salvare |
| `explainCode.test.js` | Spiegazione di un file JavaScript | Ogni riga di ogni funzione riceve una spiegazione; il testo spiegato coincide con il codice |
| | Costrutti importati | Il codice di `prices.js`, importato da `cart.js`, arriva al modello |
| | Selezione | Viene spiegato e decorato solo il codice selezionato |
| | Linguaggio senza analizzatore (Python) | Viene spiegato il file intero |
| | Profilo utente (Theory of Mind) | Le spiegazioni cambiano con il profilo e non vengono riusate dopo un cambio di profilo |
| | Cache | Una seconda esecuzione riusa le spiegazioni senza richiamare il modello |
| | Decorazioni | Si nascondono, si mostrano e si rigenerano con una nuova esecuzione |
| | Profilo assente | Si usa un profilo di default, senza salvarlo e senza aprire il questionario |
| `rag.test.js` | Documentazione di progetto | Un PDF indicizzato con `Index Project` arriva al modello; dopo `Flush DB` non più |
| `realMode.test.js` | Primo avvio senza modalità stub | `Explain Code` apre la configurazione e poi il questionario; se si chiudono senza salvare, si ferma |
| | Modello non raggiungibile | Il comando termina senza spiegazioni e senza salvare errori in cache |

In modalità test l'estensione espone i propri servizi: i test li usano per preparare profilo e configurazione (le WebView non si possono cliccare da codice) e per leggere le decorazioni (l'API di VS Code non lo permette).

## 2. Test manuali

**Preparazione comune:** aprire il repository in VS Code, eseguire `npm ci` e premere `F5`. Nella finestra che si apre, aprire la cartella `test/system/workspace`. Se non indicato diversamente, partire da uno stato pulito: `Flush Tars State` e `Flush Tars Config`.

L'esito si registra come **OK**, **KO** (con una nota su cosa è successo) o **N/A**.

| ID | Scenario | Precondizioni | Passi | Risultato atteso | Esito |
|---|---|---|---|---|---|
| M01 | Aspetto del questionario | — | Eseguire `Theory Of Mind Profiler` | Si apre la scheda con 7 domande; i pulsanti sono leggibili con tema chiaro e scuro | |
| M02 | Compilazione del questionario | — | Selezionare una risposta per ogni domanda, poi cambiarne una; premere **Save configuration** | Per ogni domanda resta evidenziata una sola risposta; compare "Configuration saved successfully!" e la scheda si chiude | |
| M03 | Profilo salvato | M02 eseguito | Eseguire `Log User Mind` | Il messaggio mostra le 7 risposte date in M02 | |
| M04 | Questionario già compilato | M02 eseguito | Eseguire `Theory Of Mind Profiler`, poi `Flush Tars State` e di nuovo `Theory Of Mind Profiler` | Prima: "User profile already configured." e nessuna scheda. Dopo il reset il questionario si riapre | |
| M05 | Aspetto della configurazione | — | Eseguire `Configure Tars` | Si apre la scheda con la scelta OpenAI/Ollama e i campi del provider selezionato | |
| M06 | Dati obbligatori | — | Con OpenAI selezionato, salvare con API key vuota; con Ollama selezionato, usare host o modello vuoto | La configurazione non viene salvata e la scheda resta aperta con un messaggio valido | |
| M07 | Salvataggio della configurazione | — | Scegliere un modello, inserire una API key qualsiasi e salvare; eseguire `Show Tars Config` | Compare "Configuration saved!" e la scheda si chiude. Nel pannello Output "TARS" il modello è indicato e la chiave è mascherata (`******`) | |
| M08 | Primo avvio guidato | Stato pulito, `tars.stubMode` spento | Aprire `src/cart.js` ed eseguire `Explain Code`; salvare la configurazione, poi il questionario | Le due schede si aprono una dopo l'altra; dopo il salvataggio il comando prosegue | |
| M09 | Spiegazioni nell'editor (stub) | `tars.stubMode` attivo, M02 eseguito | Aprire `src/cart.js` ed eseguire `Explain Code` | Compare l'avviso "STUB mode"; accanto a ogni funzione appaiono spiegazioni `[STUB n/m]`, allineate in colonna, con bordo giallo e viola alternato, leggibili con tema chiaro e scuro | |
| M10 | Mostra/nascondi | M09 eseguito | Eseguire due volte `Toggle Decorations` | Le spiegazioni spariscono e poi ricompaiono nella stessa posizione | |
| M11 | LLM reale | Una API key OpenAI valida, `tars.stubMode` spento | Configurare TARS con la chiave, eseguire `Explain Code` su `src/cart.js` con profilo "Beginner", poi con "Expert" | Le spiegazioni descrivono correttamente il codice; con "Beginner" sono più dettagliate che con "Expert" | |
| M12 | API key non valida | `tars.stubMode` spento | Configurare TARS con la chiave `sk-invalid` ed eseguire `Explain Code` | Compare un messaggio d'errore leggibile; VS Code resta utilizzabile e nessuna spiegazione viene mostrata | |
| M13 | Pacchetto installabile | — | Generare il `.vsix` con `npx @vscode/vsce package`, installarlo in un VS Code pulito ed eseguire M01, M05 e M09 | L'estensione si attiva e le WebView mostrano stile e script (verifica che `media/webview` sia nel pacchetto) | |

M11 richiede una API key a pagamento: se non è disponibile, segnare **N/A** e motivarlo.
