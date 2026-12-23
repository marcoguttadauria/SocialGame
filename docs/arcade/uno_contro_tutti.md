# G08 · Uno contro tutti

**«Il mostro attacca. Schiva e raccogli le stelle!»**

[Sessioni e proprietà](README.md) · [Contratto A](contratto.md) · [Collaudo](collaudo.md)

Chiave `uno_contro_tutti`. Profilo A. Una caccia da 40 s. Limite 40 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Sorteggia un mostro fra i connessi. Tutti gli altri sono corridori con due cuori. Arena 1200 × 600, bordi solidi, mostro fisso al centro con raggio 65. Disponi i corridori su un’ellisse di semiassi 450 e 220. Raggio 18, velocità 230 unità/s, move normalizzato. I corridori possono attraversarsi. Blocca il centro del mostro. Una sola azione del mostro per volta. Accetta attack(kind,x,y) con bersaglio interno all’arena e diverso dal centro per gli attacchi direzionali.

| Attacco | Preavviso | Effetto | Recupero dal lancio |
|---|---|---|---|
| Pestone | 1 s con cerchio tratteggiato | Un danno entro raggio 125 dal bersaglio | 2,5 s |
| Soffio | 0,8 s con cono di 80° | Spinta radiale di 180 entro 550. Un danno se si urta il bordo | 4 s |
| Risucchio | 1,2 s con spirale | Per 1 s attira tutti di 300 unità/s. Un danno entro 110 dal centro | 6 s |

Dopo un danno applica 1,5 s di invulnerabilità. A zero cuori passa a spettatore. Ogni 4 s dal secondo 4 al 36 genera una stella in una di otto posizioni sull’ellisse, libera e distante almeno 100 dai corridori, altrimenti salta. Raccogli entro 35, a parità premia il più vicino e poi l’ordine iniziale. Con tre stelle condivise azzera il contatore, interrompi l’attacco prima dei danni del passo e stordisci il mostro per 2 s. I recuperi continuano.

Vince il mostro se elimina tutti entro l’ultimo passo incluso. Altrimenti vincono i corridori. Mostro attivo riceve 300 se vince, altrimenti floor(150 × eliminati per danno / corridori iniziali). Ogni corridore attivo riceve 150 per vittoria di squadra, 100 se vivo e connesso alla fine e 25 per stella fino a due. Totals indica eliminazioni per il mostro e stelle per gli altri. winners contiene i membri attivi della squadra vincente. Dopo 3 s offline un corridore è ritirato. Se l’ultimo esce per ritiro o manca il mostro per 3 s annulla con forfeit senza punti. Non trasferire i controlli del mostro.

## 2 · Regia e telefono

Solo il mostro vede mappa tattile, selettore dell’attacco e recuperi. Gli altri vedono joystick, cuori e raccolta comune. Proietta il tocco sulla mappa compensando i margini. Sullo schermo mostra anticipazioni con forme distinte e area di impatto esatta. Anima impronta, vento e vortice sopra il terreno e sotto i corridori. Allo stordimento interrompi immediatamente l’effetto e mostra stelle sulla testa del mostro.

## 3 · Prove specifiche

- Un corridore non può attaccare. Un mostro non può muovere un corridore. Verifica il tocco ai quattro angoli dopo rotazione.
- La terza stella nello stesso passo del pestone salva il corridore. Il risucchio non può togliere due cuori nella stessa azione.
- Prova vittoria all’ultimo passo, abbandono del mostro, riconnessione dopo 2 s e 15 corridori contemporanei.
