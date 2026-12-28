# TARS — Piano dei test di sistema

| | |
|---|---|
| **Versione** | Integrazione CR1, CR2 e CR3 |
| **Ambito** | Estensione completa, eseguita in VS Code |

I test di sistema verificano TARS dal punto di vista dell'utente: l'estensione compilata (`dist/`) gira in un VS Code reale e viene usata tramite i suoi comandi. Si dividono in:

- **automatici**, in `test/system/`, eseguiti con `npm run test:system` (inclusi in `npm test`);
- **manuali**, descritti in questo documento, per ciò che un test automatico non può fare: cliccare nelle WebView, giudicare l'aspetto grafico, usare un LLM reale.

Dopo ogni merge su `master` vanno rieseguiti entrambi: fanno anche da test di regressione per CR1, CR2 e CR3.

## 1. Test automatici

Girano sul progetto di esempio `test/system/workspace`, in modalità stub: non servono API key né Ollama.

| File | Scenario | Cosa verifica |
|---|---|---|
| `smoke.test.js` | Installazione | Modalità stub spenta di default; tutti i comandi registrati; le due WebView si aprono e si chiudono senza salvare; profilo e configurazione Ollama esistenti si conservano dopo annullamento |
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
| M01 | Aspetto del questionario | — | Aprire TARS > My profile | Wizard a sette domande, indicatore di avanzamento, leggibile con tema chiaro e scuro | |
| M02 | Compilazione del questionario | — | Provare Next senza risposta; completare le domande, selezionando due lingue, poi Review e Save profile | L'avanzamento senza risposta è bloccato; riepilogo corretto; salvataggio riuscito | |
| M03 | Profilo salvato | M02 eseguito | Riaprire My profile | Si apre il riepilogo con tutte le risposte salvate | |
| M04 | Modifica mirata del profilo | M02 eseguito | Edit su un campo; annullare una modifica, poi modificarlo e salvare | Il primo annullamento conserva il valore; solo la modifica salvata persiste | |
| M05 | Aspetto della configurazione | — | Aprire AI configuration, cambiare provider; provare tema chiaro, scuro e pannello stretto | Campi contestuali e leggibili, host Ollama disponibile per entrambi i provider | |
| M06 | Dati obbligatori | Configurazione vuota | Salvare OpenAI senza chiave; Ollama senza modello, con host non HTTP(S) o contesto minore di 512 | Nessun salvataggio; messaggio leggibile; scheda aperta | |
| M07 | Configurazione OpenAI | — | Salvare con chiave fittizia; riaprire, cambiare modello lasciando vuota la chiave e salvare; poi cambiare un campo e Cancel | Chiave non visibile, modello aggiornato, chiave mantenuta; Cancel conserva l'ultima configurazione salvata | |
| M08 | Primo avvio guidato | Stato pulito, `tars.stubMode` spento | Aprire `src/cart.js` ed eseguire `Explain Code`; salvare la configurazione, poi il questionario | Le due schede si aprono una dopo l'altra; dopo il salvataggio il comando prosegue | |
| M09 | Spiegazioni nell'editor (stub) | `tars.stubMode` attivo, M02 eseguito | Aprire `src/cart.js` ed eseguire `Explain Code` | Compare l'avviso "STUB mode"; appaiono spiegazioni `[STUB n/m]` leggibili accanto al codice, senza modificare il sorgente | |
| M10 | Mostra/nascondi | M09 eseguito | Usare Hide explanations e Show explanations dal Control Center | Le spiegazioni spariscono e poi ricompaiono nella stessa posizione | |
| M11 | LLM reale | Una API key OpenAI valida, `tars.stubMode` spento | Configurare TARS con la chiave, eseguire `Explain Code` su `src/cart.js` con profilo "Beginner", poi con "Expert" | Le spiegazioni descrivono correttamente il codice; con "Beginner" sono più dettagliate che con "Expert" | |
| M12 | API key non valida | `tars.stubMode` spento | Configurare TARS con la chiave `sk-invalid` ed eseguire `Explain Code` | Compare un messaggio d'errore leggibile; VS Code resta utilizzabile e nessuna spiegazione viene mostrata | |
| M13 | Pacchetto installabile | — | Generare il `.vsix` con `npx @vscode/vsce package`, installarlo in un VS Code pulito ed eseguire M01, M05 e M09 | L'estensione si attiva e le WebView mostrano stile e script (verifica che `media/webview` sia nel pacchetto) | |

M11 richiede una API key a pagamento: se non è disponibile, segnare **N/A** e motivarlo.

| ID | Scenario di integrazione finale | Precondizioni | Passi | Risultato atteso | Esito |
|---|---|---|---|---|---|
| M14 | Control Center | — | Aprire l'icona TARS; aprire e chiudere My profile e AI configuration | Le azioni e gli indicatori sono coerenti con i dati salvati | |
| M15 | Ollama discovery | Ollama in esecuzione | AI configuration > Ollama; Refresh installed models, selezionare un modello, salvare e riaprire | Modello, host e contesto persistono; nessuna inferenza durante il salvataggio | |
| M16 | Ollama non raggiungibile | Ollama spento oppure porta non in ascolto | Refresh installed models; poi correggere l'host e riprovare | Errore leggibile; pulsante riabilitato; configurazione non sovrascritta | |
| M17 | Modalità simulazione e reale | Profilo e configurazione Ollama salvati | Execution mode > attivare STUB e generare; tornare alle impostazioni, disattivare STUB e generare su un'altra selezione | Sidebar indica STUB/Real models correttamente; annotazioni STUB e inferenza reale distinguibili | |
| M18 | Indicizzazione PDF | STUB attivo o Ollama disponibile | Aprire il workspace di esempio, creare un PDF testuale relativo al codice, Index PDF documentation, generare su una selezione nuova; Clear PDF index, generare su un'altra selezione | Indicizzazione riuscita; dopo la pulizia nessun recupero dal PDF. I PDF restano sul disco | |

Per M18, dalla radice del repository (prima di F5) si può generare un PDF di prova senza servizi esterni:

```powershell
node -e "require('./test/system/helpers/pdf').writePdf('./test/system/workspace/manual-demo.pdf', ['cartTotal sums the price multiplied by quantity for each item.', 'checkout applies the discount code to the total.'])"
```

Il PDF è ignorato da Git. Eliminarlo dopo la prova. L'indice RAG e la cache delle spiegazioni sono distinti; per evitare risultati già in cache, usare selezioni mai elaborate prima o un profilo diverso. I test reali richiedono un modello disponibile e vanno registrati come OK, KO o N/A in base all'ambiente effettivamente utilizzato.
