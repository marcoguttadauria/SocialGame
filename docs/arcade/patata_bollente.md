# G01 · Patata bollente

**«Passala prima che scoppi. Se torna, parala!»**

[Sessioni e proprietà](README.md) · [Contratto E](contratto.md) · [Collaudo](collaudo.md)

Chiave `patata_bollente`. Profilo E. Quattro micce massime di 12, 10, 8 e 6 s. Tre pause da 2 s. Limite 42 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Per ogni miccia sorteggia un possessore connesso e una durata fra il 75% e il 100% del massimo in millisecondi interi. Nessuna eliminazione permanente. Conserva holder, bersaglio, partenza, arrivo, ultimo lanciatore, eventuale parata e numero di passaggi riusciti per persona.

- Dopo 300 ms di possesso throw(target) avvia un volo di 900 ms verso un altro giocatore connesso. Blocca altri lanci. La responsabilità rimane al lanciatore fino all’arrivo.
- Solo il destinatario può usare parry una volta fra 200 ms inclusi e 900 esclusi dall’inizio del volo. Una parata troppo precoce consuma il tentativo. All’arrivo con parata valida avvia un volo di ritorno di 600 ms senza seconda parata, mantenendo la responsabilità originale. Altrimenti trasferisci possesso e accredita un passaggio al lanciatore.
- Risolvi l’esplosione prima dell’arrivo simultaneo. Se il bersaglio si scollega annulla il volo, se il responsabile si scollega assegna subito la bomba al prossimo connesso in ordine circolare e annulla il volo. Conserva la miccia. Con meno di due connessi chiudi le manche residue senza premio.
- Per miccia assegna 45 a chi è connesso allo scoppio e non responsabile, più 10 per passaggio riuscito fino a tre. Il responsabile mantiene solo i bonus. Totale e delta sono la somma, applicando la regola AFK comune.

## 2 · Regia e telefono

Pubblica possessore e traiettoria con orari, tre livelli di urgenza senza tempo esatto. Sul telefono del possessore mostra una griglia di nomi con tap o swipe verso la tessera. Al destinatario mostra uno scudo crescente, agli altri l’avviso di possibile lancio. Sullo schermo usa una parabola, una scia che si inverte alla parata e un fermo immagine con fuliggine allo scoppio. Inquadra sempre tutti i giocatori.

## 3 · Prove specifiche

- Lancio a 500 ms, scoppio a 1.400 ms. Paga il lanciatore. Con scoppio a 1.401 senza parata paga il destinatario.
- Simula parata a +199 e +200 ms, parata durante il ritorno, doppio lancio e cambio di bersaglio offline.
- Con 16 giocatori verifica selezione dell’ultima tessera senza scroll e assenza della scadenza segreta nella vista.
