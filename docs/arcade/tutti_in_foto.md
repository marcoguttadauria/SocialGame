# G06 · Tutti in foto

**«Entra nell’inquadratura e fatti vedere!»**

[Sessioni e proprietà](README.md) · [Contratto A](contratto.md) · [Collaudo](collaudo.md)

Chiave `tutti_in_foto`. Profilo A. Cinque scatti da 6 s di movimento e 2 s di fotografia. Limite 40 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Arena 1200 × 600. Disponi i giocatori in una griglia centrata di quattro colonne con passo 100. Dischi di raggio 26, velocità 240 unità/s, bordi solidi. move secondo il contratto. push spinge i vicini entro 95 di 300 unità/s per 250 ms con recupero di 2 s. Usa la direzione radiale e limita il risultato ai bordi. Reimposta posizioni e recuperi a ogni scatto.

Estrai due centri dentro [240,960] × [160,440]. La cornice 480 × 320 si muove dal primo al secondo con interpolazione lineare nei primi 5 s e resta ferma nell’ultimo. Pubblica i centri all’inizio della manche. A 6 s congela lo stato. Considera ogni volto un quadrato di lato 80 centrato sul giocatore. Disegna davanti chi ha y maggiore, a parità chi viene dopo nell’ordine iniziale. Calcola la visibilità contando i centri di una griglia 8 × 8 sul volto che ricadono nella cornice e fuori da tutti i volti davanti.

Per ogni scatto assegna round(60 × visibili / 64 × (1 − 0,5 × d)), con d pari alla distanza dal centro della cornice divisa per la semidiagonale e limitata a 1. Escludi chi è offline allo scatto. Totals e delta sommano i cinque risultati. Conserva nel risultato solo posizioni, cornice e conteggi necessari per ridisegnare la foto.

## 2 · Regia e telefono

Schermo con mirino, contorno tratteggiato e countdown negli ultimi 3 s. Mostra il volto davanti esattamente secondo l’ordine del server. Telefono con joystick, spinta e indicatore di visibilità. Allo scatto breve chiusura del diaframma, polaroid inclinata e punti per persona. In modalità ridotta mostra subito il fermo immagine.

Usa gli avatar esistenti. Le immagini del mazzo di Galleria non identificano i giocatori. Per un eventuale passo successivo prevedi una scelta esplicita sul singolo telefono, ritaglio locale, anteprima, rimozione e cancellazione a fine partita. Mantieni i volti facoltativi e fuori dai frame di movimento.

## 3 · Prove specifiche

- Volto centrale intero, mezzo coperto e totalmente coperto danno 60, 30 e 0. Due occlusioni sovrapposte non sottraggono due volte lo stesso campione.
- Prova due volti alla stessa y, spinta appena prima e appena dopo lo scatto, ritorno durante il fermo immagine.
- Ricostruisci la foto con 16 avatar da uno stato salvato. Confronta ordine, cornice e conteggi con il risultato originale.
