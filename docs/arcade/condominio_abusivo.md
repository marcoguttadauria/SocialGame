# G07 · Condominio abusivo

**«Sgancia al centro. Rinforza la torre o scuoti quella di un amico!»**

[Sessioni e proprietà](README.md) · [Contratto E](contratto.md) · [Collaudo](collaudo.md)

Chiave `condominio_abusivo`. Profilo E. Otto piani da 4 s di mira e 1 s di assestamento. Limite 40 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Usa un modello 2D di appoggio. Ogni torre parte con una base centrata in x 500 larga 400. Prepara per tutti gli stessi otto oggetti con larghezze 320, 300, 280, 260, 240, 220, 200 e 180 e massa uniforme. Il gancio oscilla fra 200 e 800 con onda triangolare di periodo 2.400 ms, parte a sinistra. Il server calcola x dal tempo di drop. Senza comando salta il piano. Memorizza la posizione al rilascio e risolvi insieme a fine mira.

Ogni giocatore ha due gettoni. Con drop può indicare brace per stabilizzare il nuovo pezzo oppure shake(target) contro un’altra torre. Consuma un solo gettone per rilascio valido. Prima posa tutti i pezzi, poi sposta di 60 verso il bordo più vicino il pezzo superiore di ogni bersaglio, a destra in caso di parità. Più scosse nello stesso piano non si sommano. Brace annulla la scossa e riporta il nuovo pezzo verso il centro del supporto fino a 80 unità.

Verifica dal basso ogni interfaccia. Interseca gli intervalli orizzontali dei due appoggi. Se l’intersezione è vuota o il centro medio dei pezzi sovrastanti cade fuori dall’intersezione chiusa, rimuovi tutta la pila da quel livello in su. Ripeti finché stabile. Conta i pezzi rimasti alla fine, spareggio per minor numero di pezzi persi. Usa la classifica per posizione del contratto, con zero punti se altezza zero. Totals indica altezza finale.

## 2 · Regia e telefono

Schermo a colonne, due file da otto quando necessario. Il telefono ingrandisce la propria torre e offre sgancio, rinforzo e selezione del bersaglio. Pubblica traiettoria e tempo iniziale, mantieni segreti i sabotaggi fino all’assestamento. Alterna sagome di mobili, animali e strumenti con una base visibile della larghezza corretta. Anima la caduta in 300 ms e il crollo in 700 ms. Conserva gli ultimi due assetti per riproporre il crollo maggiore nella rivelazione.

## 3 · Prove specifiche

- Drop a 0, 600 e 1.200 ms produce x 200, 500 e 800. Otto rilasci centrati senza attacchi danno otto pezzi.
- Su un appoggio [400,600] un baricentro a 600 è stabile, a 601 cade. Verifica il crollo di più piani.
- Inverti l’ordine dei comandi degli avversari. Due scosse contro un rinforzo producono lo stesso risultato. Rifiuta il terzo gettone senza consumare il rilascio.
