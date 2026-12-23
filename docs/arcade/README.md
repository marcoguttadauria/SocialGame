# Sviluppare i dieci minigiochi arcade

Questo è un piano di implementazione per ZeroChiacchiere. Panico totale è selezionabile dal catalogo della stanza. Lo stato delle integrazioni è nel [resoconto I](sessioni/I.md). Tempi, punteggi e soglie sono valori iniziali da provare con gruppi da 4 a 16. Il [glossario](../../GLOSSARY.md) distingue l’host sul telefono dallo schermo comune.

## Avviare la prima sessione

Copia questo incarico in una nuova sessione aperta alla radice del progetto.

> Implementa F0 seguendo docs/arcade/README.md e docs/arcade/contratto.md. Leggi il codice attuale prima di modificarlo. Consegna un round di prova accessibile solo nei test, esegui le verifiche di F0 e compila il resoconto di sessione. Lascia invariata la selezione dei giochi pubblici.

Quando F0 supera i test, usa la stessa revisione di partenza in ogni copia di lavoro. Per esempio, apri due sessioni separate per G03 e G10 e una per A. Per ciascuna usa il testo seguente sostituendo il codice e il passo. Le schede contengono le decisioni di gioco necessarie anche senza la chat originale.

> Prendi in carico G03, passo 1, in docs/arcade/README.md. Leggi il contratto, la scheda collegata e l’ultimo resoconto della tua unità. Lavora nei percorsi assegnati. Implementa e verifica il passo, registra esiti e revisione di partenza nel resoconto. Se manca una funzione comune, documenta il caso minimo e prosegui sui test indipendenti. Lascia la registrazione pubblica a I.

## Suddividere il lavoro

| Unità | Prerequisiti | Responsabilità e prova di uscita |
|---|---|---|
| F0 | Nessuno | Contratto E, adattatore Room, trasporti, interfaccia e banco di prova. Un round fittizio riceve due azioni dallo stesso telefono, va in pausa, riprende e assegna una sola volta i punti su entrambi i runtime. |
| A | F0 | Simulazione continua e strumenti di misura descritti nel [contratto](contratto.md). Due dischi collidono con lo stesso esito a 30 e 60 fps e dopo ripristino. |
| G01–G10 | F0 per E, F0 + A per A | Un proprietario per gioco. Tre passi separabili come descritto sotto. |
| I | Almeno una scheda finita | Un integratore per volta collega solo i giochi pronti e prova la partita mista secondo il [collaudo](collaudo.md). |
| Q | I per i giochi scelti | Verifica indipendente su dispositivi e rete, raccolta delle misure e decisione di rilascio per singolo gioco. |

E indica giochi che avanzano per eventi e scadenze. A indica arene aggiornate a intervalli regolari. I giochi dello stesso gruppo sono indipendenti tra loro.

| ID | Scheda | Modulo | Profilo | Punto da verificare |
|---|---|---|---|---|
| G01 | [Patata bollente](patata_bollente.md) | `patata_bollente` | E | Passaggi e parate |
| G02 | [Ghiaccio sottile](ghiaccio_sottile.md) | `ghiaccio_sottile` | A | Inerzia e collisioni |
| G03 | [Panico totale](panico_totale.md) | `panico_totale` | E | Dieci gesti a tempo |
| G04 | [La porta sbagliata](porta_sbagliata.md) | `porta_sbagliata` | E | Scelte segrete simultanee |
| G05 | [Gran Premio degli scemi](gran_premio.md) | `gran_premio` | A | Corsa e sabotaggi |
| G06 | [Tutti in foto](tutti_in_foto.md) | `tutti_in_foto` | A | Inquadratura e occlusione |
| G07 | [Condominio abusivo](condominio_abusivo.md) | `condominio_abusivo` | E | Equilibrio e crolli |
| G08 | [Uno contro tutti](uno_contro_tutti.md) | `uno_contro_tutti` | A | Ruoli asimmetrici |
| G09 | [Tiro alla fune](tiro_alla_fune.md) | `tiro_alla_fune` | E | Ritmo a squadre |
| G10 | [Il bottino](bottino.md) | `bottino` | E | Rischio e rilascio |

**Ordine consigliato.** Porta G10 fino a I per provare le scadenze segrete. In parallelo sviluppa G03 e A. Usa G06 per verificare A con una scena affollata. Aggiungi G01, G04, G07 e G09 appena disponibili. Integra G02, G05 e G08 dopo aver misurato A. La priorità riguarda il rischio tecnico, ogni scheda pronta può essere provata separatamente.

## Riprendere un gioco in tre sessioni

1. **Regole.** Crea il modulo server e i test della scheda. Con tempo e sorteggi controllati riproduci una partita completa e tutti i casi limite. Salva un esempio di vista pubblica e privata anonimizzato nel percorso dei test del gioco.
2. **Interazione.** Usa gli esempi del passo 1 nel banco di prova. Realizza controller, scena, animazioni, audio e guida italiana. Verifica input annullati, movimento ridotto e dimensioni minime. Consegna una prova browser ripetibile.
3. **Partita.** Collega i due moduli nel banco di prova F0. Verifica punteggio, riconnessione, ripetizione del round e replay. Esegui le prove del [collaudo](collaudo.md) pertinenti e passa a I l’elenco degli export, i parametri e le limitazioni.

Per parallelizzare i primi due passi concorda prima le viste in una revisione condivisa. Assegna un solo autore per file. Usa copie di lavoro distinte, per esempio rami `codex/arcade-g03` e `codex/arcade-g10`. Evita due server sulla stessa porta. Se il contratto cambia, F0 pubblica una nuova revisione con test di compatibilità e ogni gioco ripete il passo 3.

## Resoconto di sessione

Aggiorna `docs/arcade/sessioni/<ID>.md` nella copia di lavoro. Crealo al primo incarico. Se due persone lavorano sulla stessa scheda, usa suffissi distinti per passo. Passa alla sessione seguente il percorso e la revisione consegnata. Un’altra copia di lavoro vede solo i cambiamenti che hai effettivamente trasferito.

- ID, passo, data, ramo e revisione di base del contratto.
- Stato tra da iniziare, in corso, bloccato, pronto per I, integrato e verificato da Q.
- File cambiati, export, configurazione e decisioni diverse dalla scheda con motivazione.
- Comandi eseguiti, risultati, ambiente, prove mancanti e riproduzione dei difetti.
- Primo test da eseguire alla ripresa, lavoro rimasto e dipendenze richieste a un altro proprietario.

Conserva i risultati di ogni passo. Una voce “pronto per I” richiede le tre prove sopra. Se una prova fallisce, indica l’ultimo passo riuscito.
