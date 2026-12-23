# G05 · Gran Premio degli scemi

**«Alterna i piedi, salta e sorpassa!»**

[Sessioni e proprietà](README.md) · [Contratto A](contratto.md) · [Collaudo](collaudo.md)

Chiave `gran_premio`. Profilo A. Pista di 3.000 unità. Limite 45 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Una corsia per giocatore. Assegna casualmente cavalcature puramente estetiche. Conserva distanza, velocità, ultimo piede accettato, tempo di salto, effetto in corso, oggetto e arrivo. Tutti partono fermi. Ogni step(left o right) alternato distante almeno 150 ms dal precedente valido aggiunge 24 unità/s fino a 110. Il primo piede è libero. A ogni passo sottrai 40 unità/s² fino a zero e integra la distanza. Rifiuta ripetizioni senza aggiornare l’ultimo piede. Il comando accessibile a pulsante unico alterna i lati a ogni pressione distinta.

Poni ostacoli a 500, 1.100, 1.700, 2.300 e 2.800. jump dura 800 ms e si ricarica in 1,4 s. Se attraversi un ostacolo senza salto attivo dimezza la velocità e blocca i passi per 500 ms. Risolvi ogni attraversamento una sola volta. A 750, 1.500 e 2.250 assegna un oggetto se lo slot è vuoto. Sorteggia una sequenza comune. use consuma turbo (+40 alla velocità effettiva per 2 s), scudo (annulla il prossimo colpo) o buccia (rallenta del 40% per 1,5 s il concorrente non arrivato più vicino davanti). Senza bersaglio conserva la buccia. A parità scegli il primo in ordine iniziale. I rallentamenti rinnovano la durata senza sommarsi.

Ferma chi arriva. Stima il tempo di attraversamento interpolando fra le due distanze del passo e arrotonda al millisecondo. Chiudi quando tutti sono arrivati o scade il tempo. Ordina prima per tempo di arrivo crescente, poi i non arrivati per distanza decrescente. Pari merito per tempi o distanze identici. Usa la classifica per posizione. Totals indica distanza intera limitata al traguardo. Chi perde la connessione procede per inerzia fino a fermarsi.

## 2 · Regia e telefono

Schermo con panoramica di tutte le corsie e riquadro di dettaglio sul gruppo di testa. Mostra il prossimo ostacolo anche sul telefono con distanza e segnale a 120 unità. Due pulsanti grandi per i piedi, salto e oggetto separati. Sincronizza zampe, ruote o ali alla cadenza. Rendi visibili scudo e sabotaggio con icone. Salva gli ultimi 2 s di posizioni per il fotofinish, senza prolungare la fase di rivelazione.

## 3 · Prove specifiche

- Sinistro a 0, destro a 149 e destro a 150 ms danno due impulsi validi. Verifica che il comando scartato non consumi il destro.
- Da 2.998 a 3.003 in 50 ms l’arrivo è a +20 ms. Distingui due arrivi nello stesso passo.
- Verifica scudo contro buccia, leader senza bersaglio, salto scaduto esattamente all’ostacolo e fine con nessun arrivato.
