# G10 · Il bottino

**«Tieni premuto per rubare. Lascia prima che si svegli!»**

[Sessioni e proprietà](README.md) · [Contratto E](contratto.md) · [Collaudo](collaudo.md)

Chiave `bottino`. Profilo E. Tre incursioni da massimo 10 s e due intermezzi da 2 s. Limite 34 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Per ogni incursione estrai un risveglio tra 5.000 e 10.000 ms inclusi. Sorteggia zero, uno o due falsi allarmi fra 1 e 4 s a distanza di almeno 1 s. Prepara lo stesso segnale di 600 ms anche prima del vero risveglio. Conserva i tempi futuri sul server. A ogni nuova incursione azzera stato e monete provvisorie.

Ogni partecipante passa da attesa a raccolta con hold, poi a salvo con release. Una sola presa. Accredita min(100, floor(ms di tenuta / 100)) solo al rilascio. Al risveglio chi sta raccogliendo perde il provvisorio, chi è in attesa ottiene zero. Chiudi anche prima se tutti sono salvi o fuori. cancel o disconnessione durante la presa fanno perdere solo questa incursione. In pausa conserva il tempo accumulato, alla ripresa sospendi l’accumulo finché il giocatore ripreme. Il drago continua dopo la ripresa. Delta e totale grezzo coincidono con le monete salvate nelle tre incursioni.

## 2 · Regia e telefono

Schermo con montagna d’oro, avatar ai lati e drago addormentato. Pubblica solo stato attuale del drago, partecipanti in fuga e bottini già salvati. Il telefono mostra bottino provvisorio, pulsante grande e modalità tocco per iniziare e tocco per uscire. Mostra le stesse narici fumanti e lo stesso suono basso per ogni allarme. Al falso allarme il drago russa, al vero soffia una fiammata. Riepiloga salvato e perso separatamente.

## 3 · Prove specifiche

- Risveglio a 7.000 ms, presa a 1.000 e uscita a 6.999 danno 59. A 7.000 danno zero.
- Un secondo hold dopo l’incasso non riapre la presa. Un falso allarme non cambia il saldo.
- Confronta viste prima di due risvegli futuri differenti a parità di segnali. Devono coincidere. Prova cambio scheda e rilascio durante la pausa.
