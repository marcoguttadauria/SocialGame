# G09 · Tiro alla fune

**«Tira sul battito. Quando appare MOLLA, mani in alto!»**

[Sessioni e proprietà](README.md) · [Contratto E](contratto.md) · [Collaudo](collaudo.md)

Chiave `tiro_alla_fune`. Profilo E. Tre sfide di 12 battiti da 1 s e due recuperi da 2 s. Limite 40 s. Il limite di fase include gli intervalli interni. I tempi sono secondi di gioco attivo.

## 1 · Regole e server

Mescola i partecipanti e distribuiscili alternativamente tra A e B. Conserva le squadre. Per ogni sfida prepara otto TIRA, due MOLLA e due RESISTI in ordine casuale, con primo battito TIRA. Pubblica il comando solo all’inizio del battito. Centro a +500 ms. Conta le pressioni distinte, non l’autorepeat.

- TIRA vale +1 con un down fra +250 e +750 ms inclusi, zero se assente, −1 se fuori tempo o ripetuto.
- MOLLA vale +1 senza pressione e senza pulsante tenuto dall’inizio alla fine, altrimenti −1. Un disconnesso vale zero.
- RESISTI vale +1 se premuto almeno da +300 fino a +800 ms senza interruzione, altrimenti zero. Una nuova pressione dopo il rilascio nello stesso battito vale −1.

A ogni fine battito dividi la somma di ogni squadra per la sua dimensione iniziale. Aggiungi alla posizione della corda la media A meno la media B. Parti da zero, vittoria immediata a +5 per A o −5 per B. Dopo 12 battiti vince il segno del valore, zero è pareggio. Usa prodotti incrociati interi per evitare falsi pareggi. Azzera la corda tra le sfide. Se una squadra è tutta offline annulla la sfida corrente e termina. Ogni vittoria vale 100, pareggio 50, sconfitta zero. Accreditane il valore ai membri con almeno una pressione nella sfida. Totals indica punti squadra ottenuti individualmente.

## 2 · Regia e telefono

Sul telefono un pulsante elastico con comando, simbolo e alone che converge sul centro del battito. RESISTI mostra una barra di tenuta. Sullo schermo la corda scatta solo dopo il conteggio e gli avatar slittano in base allo spostamento. Segnale acustico prima del centro, bandierina e tacche numerate. Alla vittoria i perdenti finiscono nel fango. Esponi il contributo personale solo sul controller.

## 3 · Prove specifiche

- Tre contro due, tutti perfetti danno zero spostamento. Due su tre contro uno su due danno +1/6.
- Verifica due pressioni sulla stessa nota, tenuta fra RESISTI e MOLLA, pausa a metà tenuta e pareggio esatto.
- La vittoria anticipata cancella i battiti restanti e avvia un solo recupero.
