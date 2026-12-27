# CR2 - Supporto ai modelli Ollama locali: implementazione

## Obiettivo

La Change Request 2 introduce il supporto ai modelli open-weight eseguiti localmente tramite Ollama, mantenendo OpenAI come provider alternativo.

## Implementazione

Sono stati aggiunti:

- Selezione tra OpenAI e Ollama nella configurazione dell'estensione.
- Configurazione dell'URL Ollama, del modello chat e del numero di token di contesto.
- Migrazione delle configurazioni esistenti e normalizzazione dello schema dei dati.
- Scoperta dei modelli Ollama installati tramite `GET /api/tags`.
- Download automatico del modello chat selezionato quando non e' installato.
- Provider Ollama nella factory dei modelli con supporto allo structured output JSON Schema.
- Uso di un trasporto HTTP Node compatibile con Ollama sia per il chat sia per gli embedding.
- Disattivazione della modalita' thinking dei modelli Qwen3 per evitare generazioni troppo lunghe.
- Prompt Ollama specifico, piu' breve e esplicito riguardo alla riproduzione del codice sorgente.
- Fallback per il caso in cui il modello inserisca una spiegazione nel campo normalmente usato per il codice.
- Integrazione con Theory of Mind e con il RAG basato su PDF.
- Embedding PDF con il modello `mxbai-embed-large:335m-v1-fp16`.
- Elaborazione degli embedding in batch e troncamento delle query RAG troppo lunghe.
- Misura del tempo di invocazione per ogni costrutto spiegato.
- Log diagnostici per configurazione, recupero RAG, richieste Ollama, embedding e rendering delle decorazioni.
- Cache delle spiegazioni separata per provider e modello.

## RAG

Il comando `Index Project` indicizza i PDF presenti nella cartella aperta nel workspace.

Le pagine vengono:

1. estratte dal PDF;
2. suddivise in chunk;
3. pulite dagli spazi ridondanti;
4. convertite in vettori dal modello Ollama degli embedding;
5. salvate nell'indice in memoria.

L'indice viene ricreato all'avvio del Development Host, quindi `Index Project` deve essere rilanciato dopo un riavvio.

Durante la generazione degli embedding TARS mostra la fase corrente e registra in `Output > TARS` il numero di pagine, chunk, batch e tempi completati.

## Configurazione Ollama

Eseguire Ollama con il modello chat configurato:

```powershell
ollama pull qwen3:4b
ollama pull mxbai-embed-large:335m-v1-fp16
ollama serve
```

Su sistemi senza GPU CUDA compatibile si puo' avviare Ollama in modalita' CPU:

```powershell
$env:OLLAMA_LLM_LIBRARY = "cpu"
ollama serve
```

In TARS, aprire `Configure Tars`, selezionare Ollama e inserire l'host e il modello chat.

## Verifica manuale

Sono stati verificati manualmente:

- spiegazioni di funzioni Java semplici;
- metodi Java con cicli e condizioni;
- spiegazione del metodo `PetType.parse`;
- variazione delle spiegazioni dopo il cambio del profilo Theory of Mind;
- spiegazione di workflow GitHub Actions;
- indicizzazione di un PDF di 15 pagine;
- recupero RAG con Ollama;
- coerenza delle spiegazioni con il contenuto del PDF;
- gestione di Ollama non raggiungibile.

## Prestazioni misurate

I tempi sono stati misurati in ambiente locale su CPU con `qwen3:4b`.

| Caso | Dimensione | Esito | Tempo |
|---|---:|---|---:|
| Dipendenze JUnit/Mockito | 424 caratteri | 2 spiegazioni | 20,587 s |
| Test Java `ownerList` | 286 caratteri | 3 spiegazioni | 16,655 s |
| Metodo `PetType.parse` | 308 caratteri | 6 spiegazioni | 17,795 s |
| `PetType.parse` con nuovo profilo ToM | 308 caratteri | 6 spiegazioni | 26,577 s |
| Workflow Docker | 1299 caratteri | 7 spiegazioni | 68,738 s |
| Workflow CodeQL con RAG | 1295 caratteri | 4 spiegazioni | 98,095 s |

Per il PDF di prova:

- 15 pagine estratte;
- 92 chunk creati;
- 12 batch di embedding;
- indicizzazione completata in 21,630 s;
- embedding della query RAG in 405 ms;
- recupero RAG seguito da spiegazione confermata come coerente con il PDF.

I tempi sono misurazioni prelimolari della sessione di sviluppo, non benchmark statistici ripetuti.

## Test automatizzati

Sono stati aggiunti o aggiornati test per:

- factory OpenAI/Ollama;
- configurazione e migrazione;
- scoperta e download dei modelli Ollama;
- parsing dello structured output;
- trasporto HTTP Ollama chat ed embedding;
- batching degli embedding;
- troncamento delle query RAG troppo lunghe;
- indicizzazione dei PDF;
- recupero RAG con indice vuoto o disponibile;
- fallback delle spiegazioni Ollama;
- misura dei tempi di spiegazione;
- selezioni esplicite, cache e decorazioni.

Verifiche effettuate:

- lint superato;
- test unitari superati;
- compilazione dell'estensione superata;
- pacchetto VSIX generato.

## Confronto con OpenAI

Il confronto quantitativo con OpenAI non e' stato incluso perche' non e' stata disponibile una chiave OpenAI durante questa fase. Il lavoro e il report lasciano separati i dati Ollama e predisposti i punti di configurazione, cache e misura necessari al collega che eseguira' il confronto.

## Limitazioni

- L'indice RAG e' in memoria e viene ricreato dopo il riavvio dell'Extension Development Host.
- La latenza dipende dal modello, dal hardware, dal numero di chunk e dalla lunghezza del codice.
- L'uso di Ollama su CPU richiede tempi maggiori rispetto a un ambiente GPU.
- Mancano repliche sufficienti per mediane statistiche robuste.
- Il confronto OpenAI resta da completare.
