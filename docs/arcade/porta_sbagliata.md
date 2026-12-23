# G04 · La porta sbagliata

**«Scegli una porta. Se ti seguono, dividete il premio!»**

[Sessioni e proprietà](README.md) · [Contratto E](contratto.md) · [Collaudo](collaudo.md)

Chiave `porta_sbagliata`. Profilo E. Cinque manche da 6 s di scelta e 2 s di apertura ciascuna. Limite 40 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Mescola a ogni manche tre contenuti distinti con Fisher–Yates e deck.randomness. Tesoro vale 60 da dividere, trappola zero, sorpresa vale 30 a ciascuno se almeno due entrano e zero se si entra soli. All’inizio svela un indizio vero, indicando una porta scelta a caso fra le due senza trappola. Tutti conoscono il suggerimento. Il rischio è trovare la porta sicura troppo affollata.

Accetta choose(door) con A, B o C. Conserva solo l’ultima scelta valida per giocatore fino alla scadenza, anche in caso di disconnessione. Attendi sempre tutti i 6 s per permettere ripensamenti. Chi non sceglie resta fuori. Congela i gruppi, distribuisci floor(60 / occupanti) per il tesoro, scarta il resto. Accredita all’apertura. Somma i guadagni in totals e delta. Una manche già aperta conta anche se si salta l’animazione.

## 2 · Regia e telefono

Tre porte con forme differenti e un cartello sopra quella suggerita. Sul telefono tre pulsanti, spunta privata e testo “Puoi ancora cambiare”. Nella vista comune pubblica solo quanti hanno scelto. Nessun movimento rivela la destinazione prima del blocco. Poi 600 ms di corsa, 400 ms di apertura e 1 s per mostrare monete, botola o festa di gruppo. Con 16 persone impila gli avatar e indica il divisore sopra il gruppo.

## 3 · Prove specifiche

- Sette al tesoro ottengono 8 ciascuno. Uno alla sorpresa ottiene zero, due ricevono 30 ciascuno.
- Sposta l’ultimo giocatore da B a C. Verifica una sola presenza e assenza di destinazioni nelle viste altrui prima dell’apertura.
- Prova tutti sulla stessa porta, nessuna scelta e riconnessione subito dopo il blocco.
