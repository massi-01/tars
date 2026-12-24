# CR2 — Valutazione preliminare Ollama

## Ambiente

- Modello chat: `qwen3:4b`
- Modello embedding: `mxbai-embed-large:335m-v1-fp16`
- Ollama: 0.40.25
- Esecuzione chat: CPU
- Indice RAG: memoria dell'Extension Development Host
- Provider di confronto OpenAI: non disponibile nella sessione di verifica

## Qualita funzionale

| Scenario | Esito |
|---|---|
| Selezione Java semplice | Corretto |
| Metodo Java con ciclo e condizioni | Corretto |
| Metodo Java `PetType.parse` con profilo standard | Corretto |
| Lo stesso metodo con profilo diverso | Corretto e con livello di dettaglio diverso |
| Dipendenze XML | Corretto |
| Workflow GitHub Actions Docker | Corretto |
| Workflow CodeQL con RAG | Corretto e coerente con il PDF |
| Ollama non raggiungibile | Gestito con messaggio ed errore esplicito |

## Prestazioni misurate

| Frammento | Caratteri | Esito | Tempo |
|---|---:|---|---:|
| Dipendenze JUnit/Mockito | 424 | 2 spiegazioni | 20.587 s |
| Test Java `ownerList` | 286 | 3 spiegazioni | 16.655 s |
| Metodo `PetType.parse` | 308 | 6 spiegazioni | 17.795 s |
| `PetType.parse` con nuovo profilo ToM | 308 | 6 spiegazioni | 26.577 s |
| Docker workflow | 1299 | 7 spiegazioni | 68.738 s |
| Workflow CodeQL con RAG | 1295 | 4 spiegazioni | 98.095 s |

## RAG

- PDF: 15 pagine
- Chunk indicizzati: 92
- Numero batch: 12
- Tempo PDF scan: 357 ms
- Tempo indicizzazione embedding: 21.630 s
- Tempo embedding di una query RAG: 405 ms
- Risultato: documentazione recuperata e spiegazioni coerenti con il PDF

## Conclusioni preliminari

Ollama in locale supporta spiegazioni selezionate, cache, ToM, RAG e output strutturato con questo modello.
La latenza aumenta sensibilmente su workflow grandi e con RAG; il modello locale resta utilizzabile ma richiede un confronto ripetuto per stabilire mediane affidabili.

## Limitazioni

- Mancano repliche sufficienti per una mediana statistica.
- Mancano dati OpenAI comparabili nello stesso hardware e sugli stessi snippet.
- Il test RAG usa un indice in memoria: occorre indicizzare di nuovo dopo il riavvio dell'Extension Development Host.
