# G03 · Panico totale

**«Leggi il comando e agisci subito!»**

[Sessioni e proprietà](README.md) · [Contratto E](contratto.md) · [Collaudo](collaudo.md)

Chiave `panico_totale`. Profilo E. Dieci prove da 6, 6, 6, 5, 5, 5, 4, 4, 4 e 3 s. Nove stacchi da 600 ms. Limite arrotondato a 54 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Mescola i dieci tipi senza ripetizioni. Tutti ricevono la stessa prova e gli stessi bersagli. Ogni modulo di prova produce parametri iniziali, riduttore degli input, vista e valutazione a scadenza. Salva solo il risultato del giocatore dopo il primo successo o errore definitivo. Mantieni la durata per tutti. Ogni successo vale 30, totals indica successi. Il comando di inattività da solo non rende attivo un AFK.

Usa coordinate normalizzate 0–1000 con origine in alto a sinistra. Il tempo relativo u va da 0 a 1. Valuta al tempo di ricezione. Per i tracciati campiona ogni 100 ms e limita il contributo di ogni segmento a 200 unità. Nessun messaggio “ho vinto”.

| Prova | Input e criterio di riuscita | Risposta visiva |
|---|---|---|
| Schiaccia | Un tap entro raggio 130 da (200 + 600u, 500) | La mosca si appiattisce |
| Sbuccia | Tre trascinamenti distinti verso il basso di almeno 350 ciascuno | Si stacca una striscia per gesto |
| Disinnesca | Primo tap sul filo indicato da simbolo e colore fra tre | Il filo si arriccia |
| Non toccare | Nessun pointerdown nell’area attiva per tutta la prova, sempre connesso | Il pulsante tenta di attirare il dito |
| Lava | Attraversa quattro volte da x ≤ 250 a x ≥ 750 o viceversa alternando, entro y 300–700 | La schiuma scopre i denti |
| Riempi | Una tenuta di durata tra 0,45 e 0,70 della prova, estremi inclusi | Il liquido sale verso una fascia |
| Acchiappa | Seleziona una di tre corsie. Cattura almeno due uova a u 0,35, 0,60 e 0,85, con preavviso di 0,25 | Il cestino si piega all’impatto |
| Tira | Parti entro raggio 120 da (500, 300) e raggiungi y ≥ 800 senza rilasciare | Il pelo si tende e scatta |
| Salta | Un solo tap a u fra 0,40 incluso e 0,70 escluso | La rana supera un tronco |
| Gonfia | Da cinque a sette tap distanti almeno 120 ms, l’ottavo valido fa scoppiare il pallone | Aumenta il volume a ogni tap |

## 2 · Regia e telefono

Comando centrale e illustrazione animata sullo schermo, griglia di spie per i risultati solo allo stacco. Sul telefono la stessa parola sopra l’area di gesto. Al cambio stageId rilascia la cattura e ignora dita già abbassate finché si sollevano. Offri pulsanti direzionali che generano la stessa sequenza campionata per chi non trascina. In movimento ridotto sostituisci gli stacchi con un cambio netto e mantieni le traiettorie necessarie.

## 3 · Prove specifiche

- Crea una tabella con un successo e un fallimento per ciascuna delle dieci righe. Verifica 300 punti su dieci successi.
- Con una prova di 4 s una tenuta di 1.800 ms riesce e una di 2.801 ms fallisce. Otto tap validi annullano il risultato provvisorio.
- Verifica che il dito lasciato giù dalla prova precedente e un pacchetto tardivo non facciano fallire “Non toccare”. Un giocatore assente per tutto il round riceve zero.
