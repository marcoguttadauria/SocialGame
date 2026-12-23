# G02 · Ghiaccio sottile

**«Scivola, spingi e resta sul ghiaccio!»**

[Sessioni e proprietà](README.md) · [Contratto A](contratto.md) · [Collaudo](collaudo.md)

Chiave `ghiaccio_sottile`. Profilo A. Due manche da 25 s con 3 s di recupero. Limite 53 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Arena quadrata di lato 900. Piattaforma circolare centrata di raggio iniziale 400. Disponi i giocatori equidistanti su una circonferenza di raggio 250 con rotazione casuale comune. Dischi di raggio 22. A ogni passo aggiungi al vettore velocità la direzione move moltiplicata per 520 e per i secondi del passo. Moltiplica per 0,96 e limita a 360 unità/s. Risolvi le collisioni elastiche con coefficiente di restituzione 0,85.

Dash usa l’ultima direzione non nulla, inizialmente verso il centro. Aggiungi 240 unità/s e alza il limite a 540 per 300 ms. Recupero di 2,5 s. A 5, 10, 15 e 20 s elimina un anello esterno di spessore 65. Segnala la crepa 1,5 s prima. Dopo movimento e collisioni applica il nuovo bordo. Cade chi ha il centro oltre il raggio. Registra insieme tutte le cadute del passo. Un giocatore offline prosegue per inerzia senza comandi e cade dopo 2 s di assenza continuativa.

Chiudi con al massimo un superstite o a 25 s. Ordina per sopravvivenza, con superstiti davanti a tutti e pari merito nello stesso passo. Usa la classifica per posizione su ciascuna manche considerando attivi solo quelli con comandi in quella manche. Delta finale uguale alla metà arrotondata della somma dei due punteggi. Totals indica millisecondi sopravvissuti complessivi. Riparti con tutti i connessi nella seconda manche.

## 2 · Regia e telefono

Vista dall’alto, centro visibile sotto ogni avatar, ombra sull’acqua e freccia di spinta. Il controller mostra joystick e spallata con anello di ricarica. Disegna prima crepe sottili poi una linea piena sul futuro bordo. Un urto deforma il personaggio per 120 ms. Alla caduta lascia uno spruzzo e una pinna. Il telefono passa a spettatore con tempo di sopravvivenza e attesa della prossima manche.

## 3 · Prove specifiche

- A 5 s un centro a distanza 335 resta, a 336 cade. Due cadute contemporanee assegnano pari merito anche se non resta nessuno.
- Verifica spallata contro due avversari, recupero a 2.499 e 2.500 ms, disconnessione di 1.950 e 2.000 ms.
- Confronta lo stesso tracciato di comandi con animazioni a 30 e 60 fps. Nessun movimento degli eliminati può spostare i superstiti.
