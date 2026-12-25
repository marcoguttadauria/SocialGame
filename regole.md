# Regole dei giochi

Questa guida descrive i minigiochi disponibili e i valori iniziali di [config.default.json](./config.default.json). In lobby l’host può scegliere ordine, ripetizioni e durata delle fasi. Le altre regole e i punteggi si configurano sul server locale. Per avviare una partita consulta il [README](./README.md).

Ogni round inizia quando tutti i giocatori connessi confermano di essere pronti. Quando la fase propone una scelta, puoi cambiarla fino allo scadere del timer. Invia la scelta appena sei sicuro per renderla definitiva, oppure aspetta la scadenza: il gioco userà automaticamente l’ultima selezione valida. Le fasi che prevedono la chiusura anticipata terminano quando tutti gli aventi diritto hanno confermato. In lobby il posto resta riservato per 90 secondi. Durante la partita le disconnessioni mettono in pausa il gioco fino alla [ripresa](./README.md#riprendere-una-partita-interrotta). I punteggi sono cumulativi e la classifica compare fra i round.

## Bonus e penalità comuni

Nelle fasi a scelta, il bonus velocità considera prima gli invii confermati. Tra le risposte automatiche conta l’ordine in cui è stata ricevuta l’ultima modifica. Nei giochi che li prevedono, i valori iniziali sono: penalità AFK −100, risposta senza voti −50, voto a una risposta vincente (Cecchino) +40, bonus velocità +50 e bonus serie +100 al raggiungimento di tre quiz corretti consecutivi. Nei confronti creativi il premio vincente può essere moltiplicato per 1,5 in un triello, per 1,5 se riceve almeno il 75% dei voti validi e per 2 se nel gruppo è presente un altro giocatore in testa alla classifica. I moltiplicatori si applicano insieme quando previsti. I punteggi dei confronti creativi e di Preferiresti sono arrotondati alla decina più vicina. I dettagli e le eccezioni sono nelle sezioni seguenti.

## Sfide lampo

Dopo la classifica può partire una sfida a sorpresa. Le partite fino a tre round saltano le sfide. Quelle da quattro o cinque ne includono una. Da sei round in su ne compaiono due diverse, in pause non consecutive. Il sorteggio avviene a ogni partita.

La sfida parte automaticamente dopo 5 secondi di istruzioni. Ogni giocatore ha un solo tentativo. I risultati appaiono insieme per 5 secondi e i bonus si sommano subito al totale. Errori e risposte mancanti valgono zero.

| Sfida | Come si gioca | Bonus |
| --- | --- | --- |
| Dieci netti | Premi STOP a 10 secondi. Il cronometro sparisce dopo 2 secondi. Il tempo si ferma quando il server riceve il tocco. | 100 punti entro ±0,25 s, 60 entro ±0,60 s, 30 entro ±1 s |
| Intruso lampo | Guarda sei icone sullo schermo comune per 3 secondi. Tra le sei sul telefono, tocca quella nuova. | 100 punti per l’icona giusta |
| Tre indizi, quattro tasti | Memorizza tre icone in 3 secondi e ripetile in ordine sul telefono. La stessa icona può apparire più volte. | 100 punti per la sequenza esatta |
| Falso via | Tocca solo quando compare «VIA!». Ogni segnale dura un secondo. | 100 punti per un tocco sul segnale giusto |
| Quanti erano? | Conta le paperelle in 2 secondi, poi scegli il numero sul telefono. | 100 punti per il numero esatto, 60 per un errore di una, 30 per un errore di due |
| Uno solo | Hai 8 secondi per decidere se premere «Mi butto» in segreto. | 100 punti a chi preme se tutti gli altri si astengono |

## Sputtanamento

La partita predefinita comprende un round di sei domande, con tre quiz alternati a tre sondaggi. Ci sono 20 secondi per scegliere. La domanda si chiude prima se tutti confermano.

| Evento                                                         |      Punti |
| -------------------------------------------------------------- | ---------: |
| Risposta corretta al quiz                                      |       +150 |
| Prima risposta corretta ricevuta dal server                    |  +50 extra |
| Tre quiz corretti consecutivi, ignorando i sondaggi            | +100 extra |
| Voto per uno degli eletti nel sondaggio, inclusi i pari merito |       +120 |
| Nessuna risposta entro la scadenza                             |       −100 |

Nei sondaggi compaiono i nomi dei connessi all’apertura della domanda. Fino a sei candidati è vietato l’autovoto. Senza voti validi non ci sono eletti. Le reazioni sono disponibili nell’attesa e dopo aver risposto, con tre secondi di pausa fra invii.

Nuovi giocatori possono entrare solo in lobby. Se un telefono o lo schermo principale si scollega, il timer si ferma. Si riprende quando tutti sono collegati. L’host o lo schermo principale può rimuovere chi lascia. Sotto il minimo di giocatori si passa al podio dopo il round in corso. Se resta una sola persona si passa direttamente al podio alla ripresa.

## Trivia

In **Impostazioni partita**, scegli **Trivia** per un round e seleziona almeno un mazzo e una categoria. Le domande devono appartenere sia a uno dei mazzi sia a una delle categorie selezionate. Per salvare il round servono almeno dieci carte disponibili.

Il round propone dieci domande distinte, con quattro opzioni e 20 secondi per rispondere. Dopo ogni domanda compaiono la soluzione e la spiegazione. Una risposta corretta vale 150 punti, con 50 punti extra per la prima risposta corretta. Una risposta errata vale zero e una risposta mancata costa 100 punti.

## Panico totale

In **Impostazioni partita**, scegli **Panico totale** per uno o più round. In ogni round i giocatori affrontano dieci prove diverse in ordine casuale. Il comando appare sullo schermo comune e sul telefono. Le prove durano da tre a sei secondi, per un massimo di 54 secondi con gli stacchi.

Tocca, trascina o tieni premuto quando compare il comando. Usa i pulsanti con le frecce se preferisci evitare i trascinamenti. In «Riempi» puoi toccare per iniziare la tenuta e toccare di nuovo per lasciarla nella fascia. In «Non toccare» lascia il pulsante fino allo stacco e resta connesso.

Ogni successo vale 30 punti, fino a 300 a round. Gli esiti compaiono sullo schermo alla fine di ogni prova. Chi resta inattivo per tutto il round riceve zero punti, senza penalità.

## Botta e risposta

I giocatori scrivono risposte a una frase sul telefono. Fino a cinque partecipanti competono insieme. Con più giocatori si formano duelli e, se necessario, un triello. Le risposte sono anonime fino alla rivelazione e l'autovoto è bloccato. Il tasto panico propone una risposta con metà dei punti di vittoria.

La scrittura dura 60 secondi e ogni votazione 10 secondi. Il premio base è 200 punti, con bonus per triello, votazione oltre la soglia prevista, taglia sul leader e voto alla risposta vincente. Il gruppo fino a sei giocatori gioca due tornate di scrittura, quello più numeroso una. In caso di parità il premio viene suddiviso. Le risposte assenti e i voti mancati comportano la penalità AFK.

## Galleria degli orrori

Ogni giocatore ha 120 secondi per disegnare sul telefono una frase diversa. Nella variante predefinita `duels`, l'arena, i duelli o il triello confrontano i disegni in forma anonima, con voto, punteggi e rivelazione degli autori. Ogni disegno viene mostrato con la propria frase. Sono disponibili cancella e invia, e la tela vuota è considerata una mancata risposta.

Per usare la variante `fake_titles`, modifica `games.galleria_orrori.variant` in `config.json` a server fermo. Ognuno inventa un titolo falso per un disegno altrui, poi il gruppo cerca il titolo originale. Per ogni disegno votano i giocatori diversi dall'autore del disegno e dall'autore del titolo falso. Questa scelta mantiene le risposte imparziali quando ogni giocatore scrive un solo titolo falso. I punteggi per chi indovina o inganna sono configurabili.

## Indovina la parola

A turno, ogni giocatore sceglie sul telefono una delle tre parole segrete e la disegna senza lettere o numeri. Il disegno appare in diretta sullo schermo comune. Gli altri inviano tentativi privati per 105 secondi, o finché tutti indovinano. Il primo a indovinare prende 100 punti, gli altri 50 e chi disegna prende 50 punti se qualcuno indovina. Allo scadere dei 10 secondi vale l’ultima parola selezionata. Se la scelta manca, il gioco seleziona la prima parola.

## Catena di disegni

Ognuno scrive una frase. Le catene avanzano in parallelo e ogni giocatore vede solo l’ultimo contributo della catena ricevuta. Con quattro giocatori si fa un passaggio di disegno e uno di descrizione. Da cinque in su si aggiunge un altro passaggio per tipo. Si scrive in 25 secondi e si disegna in 105. Se manca un contributo si passa avanti l’ultimo disponibile. Quando nella stessa fase ci sono attività diverse, vale il tempo più lungo tra quelle assegnate.

Il gruppo vede le catene con almeno un disegno, una alla volta, poi vota la più divertente tra quelle partite dalle frasi altrui. Il premio di 150 punti va a chi ha scritto la frase iniziale ed è diviso in parti intere uguali in caso di parità.

Entrambi i minigiochi sono disponibili in **Impostazioni partita**, dove l’host può aggiungerli e regolare i tempi.

## Fabbrica del meme

In lobby i giocatori possono caricare fino a 16 foto complessive per la partita; le foto vengono ridotte sul telefono e rimangono nella memoria del server. Il mazzo locale è sempre disponibile. Durante il round si scrive una didascalia per l’immagine assegnata al proprio gruppo. In `games.fabbrica_meme.mode` si può scegliere `free_text` oppure `cards`, con cinque didascalie fra cui scegliere.

Fino a cinque giocatori gareggiano insieme; con gruppi più grandi si formano batterie bilanciate e votano i giocatori delle altre batterie. Nell’arena unica tutti votano, senza autovoto. Le didascalie sono anonime fino alla rivelazione. Il primo posto vale 220 punti, il secondo 100 nelle batterie di almeno quattro giocatori; in caso di parità il premio della posizione viene diviso. Si applicano i bonus di unanimità, taglia e voto vincente, oltre alle penalità AFK e zero voti. Scrittura e voto durano rispettivamente 30 e 12 secondi per impostazione predefinita.

## Alta Marea

Da 2 a 8 persone. Un turno di Alta Marea comprende tutte le mani necessarie per arrivare a 6 onde di penalità. In lobby i posti riservati per la riconnessione contano nel limite di otto. Se il gruppo cresce, l’host può sostituire il gioco senza rifare il programma.

### Preparazione

In **Impostazioni partita** scegli il mazzo. **Prima partita** distribuisce 5 carte a testa senza missioni. **Missioni normali** usa le 24 carte verdi. **Tutte le 36 missioni** aggiunge 12 carte esperte rosse ed è la modalità iniziale.

Il [mazzo stampabile](./output/pdf/Alta-Marea.pdf) comprende 55 carte numerate, un Jolly, 36 missioni e 17 carte Onda fronte-retro. Ci sono anche sette promemoria. Stampa i 13 fogli A4 fronte-retro sul lato lungo al 100%. Per giocare su carta, tieni separati i tre mazzi e segna le puntate. Usa il fronte delle penalità per 1 onda e il retro per 3. Se esaurisci i segnalini, annota il totale. Nell’app il conteggio è automatico.

### Una mano

1. Il primo mazziere è il primo giocatore nell’elenco. Scopri una missione e distribuisci a ciascuno il numero di carte indicato, pescando fra i numeri da 1 a 55 e il Jolly. Metti da parte le altre carte coperte.
2. **Puntate** · Dal mazziere, in ordine di posto, ciascuno dichiara quante prese farà. La somma deve essere diversa dalle prese disponibili. Con cinque prese e quattro già dichiarate, l’ultimo non può puntare uno. Nell’app hai 25 secondi per decidere.
3. **Prese** · Apre il mazziere. Ciascuno gioca una carta, con 15 secondi per scelta nell’app. Vince il valore più alto indipendentemente dal colore. Il vincitore apre la presa successiva. Quando giochi il Jolly scegli un intero da 0 a 56. A parità prevale la prima carta in ordine di gioco, anche nelle prese simultanee.
4. **Onde** · Quando tutti hanno esaurito la mano, conta una penalità per ogni presa in più o in meno rispetto alla puntata. Con una puntata di 1 e tre prese vinte ricevi 2 onde. Applica anche gli effetti della missione.
5. **Fine** · Se almeno una persona raggiunge o supera 6 onde, vince chi ne ha meno, anche a pari merito. Ogni vincitore riceve 300 punti nella classifica di ZeroChiacchiere. Altrimenti passa il ruolo di mazziere al posto successivo, rimescola le carte numerate con il Jolly e scopri una nuova missione.

### Missioni

La regola sulla carta prevale su quella generale. Il foglio italiano descrive gli effetti senza elencare tutte le singole carte. Nomi, combinazioni, frequenze, valori delle due facce Onda e spareggio del Jolly sono scelte di questa edizione. Il [catalogo delle missioni](./src/games/marea-missions.ts) definisce le 36 varianti.

| Missione normale | Effetto |
| --- | --- |
| Corrente | Dopo le puntate scegli una o due carte da passare nella direzione indicata. Tutti consegnano prima di ricevere. |
| Vortice | Dopo le puntate passa tutta la mano nella direzione indicata. |
| Divieto | Esclude la puntata 0 oppure 1. |
| Specchio | Prima della tua puntata vedi solo le mani altrui. |
| Rinforzi | Ricevi due carte, punti su tre prese e peschi la terza dopo le puntate. |
| Acqua limpida | Dopo le puntate tutte le mani sono pubbliche. |
| Salvagente | Se indovini scarta tante onde quanto avevi puntato, fino a zero. |
| Onda unica | Tutti giocano insieme a carte coperte, poi scoprono la presa. |

| Missione esperta | Effetto |
| --- | --- |
| Riflusso | Vince il valore più basso. |
| Lampo | Hai 3 secondi per memorizzare la mano prima di puntare. |
| Frangente | La prima presa, l’ultima o entrambe costano un’onda extra ciascuna, come indicato sulla carta. |
| Nebbia | Dopo 5 secondi copri le carte, punti e giochi al buio. Se scopri il Jolly, ne scegli il valore. |
| Eco | Non puoi ripetere la puntata appena dichiarata. |
| In tandem | Dopo le puntate scegli un’altra persona. Aggiungi al tuo errore anche il suo, senza concatenare le scelte. |
| Estremi | Gioca la carta più alta o più bassa. Con il Jolly puoi scegliere il valore. |
| Scogliera | Se nella presa compare almeno un valore da 3 a 8, il vincitore riceve un’onda extra. |
| Baratto | Dopo ogni presa, finché restano carte, il vincitore sceglie con chi scambiarne una. Entrambi scelgono la carta da cedere. |

Nell’app il timer parte subito a ogni azione. Alla scadenza vale l’ultima selezione o, se manca, la prima opzione valida. I giocatori con sessione scaduta vengono sostituiti da scelte automatiche e non partecipano alla vittoria.

## Secret Hitler

Da 5 a 10 persone, senza timer. Ogni turno di ZeroChiacchiere equivale a una partita completa. Apri **Il tuo ruolo** sul telefono, leggi la scheda in segreto e premi **Ho letto**. Puoi riaprirla durante la partita.

| Giocatori | Liberali | Fascisti oltre a Hitler | Poteri delle prime tre leggi fasciste |
| --- | --- | --- | --- |
| 5–6 | 3–4 | 1 | Nessuno, nessuno, ispezione |
| 7–8 | 4–5 | 2 | Nessuno, indagine, elezione speciale |
| 9–10 | 5–6 | 3 | Indagine, indagine, elezione speciale |

C’è sempre un Hitler, che gioca con i fascisti. I fascisti si riconoscono e sanno chi è Hitler. Solo in 5 o 6 Hitler conosce il suo alleato. I liberali ignorano tutti gli altri ruoli.

**Elezione.** Il primo Presidente è estratto a sorte, poi si segue l’ordine di ingresso. Il Presidente candida un’altra persona a Cancelliere. Gli ultimi Presidente e Cancelliere eletti non sono candidabili a Cancelliere. Con cinque persone in vita o meno, il divieto riguarda solo l’ultimo Cancelliere. Discutete e votate, candidati compresi. I voti diventano pubblici insieme. Senza una maggioranza assoluta di sì, la presidenza passa al giocatore successivo.

**Leggi.** Si parte con 6 leggi liberali e 11 fasciste. Presidente e Cancelliere restano in silenzio. Il Presidente guarda tre leggi e ne scarta una. Il Cancelliere riceve le due restanti e sceglie quale approvare. Le carte scartate rimangono segrete. Dopo potete mentire sulle carte ricevute. Se nel mazzo restano meno di tre carte, il gioco le rimescola con gli scarti.

**Poteri.** Il Presidente deve usare il potere indicato sul tabellone. L’ispezione mostra le prime tre leggi in ordine. L’indagine rivela solo il partito e nessuno può subirla due volte. L’elezione speciale assegna la presidenza a un altro giocatore per una sola elezione, poi la rotazione riprende da chi seguiva il Presidente che ha usato il potere. La quarta e la quinta legge fascista impongono ciascuna un’esecuzione. Chi viene eliminato tace e non partecipa più alle decisioni. Il suo ruolo resta segreto a meno che sia Hitler.

**Veto e caos.** Dopo la quinta legge fascista il Cancelliere può chiedere di scartare entrambe le leggi. Se il Presidente rifiuta, il Cancelliere deve approvarne una. Ogni veto accolto e ogni governo respinto fanno avanzare il contatore. Al terzo fallimento entra in vigore la prima legge del mazzo senza poteri e decadono i limiti di candidatura. Ogni legge approvata azzera il contatore.

**Vittoria.** I liberali vincono con cinque leggi liberali o eliminando Hitler. I fascisti vincono con sei leggi fasciste o se Hitler viene eletto Cancelliere quando sono già in vigore almeno tre leggi fasciste. Tutti i membri della squadra vincitrice, anche se eliminati, ricevono 300 punti. Se l’host rimuove un partecipante durante la partita, il turno viene annullato senza punti.

[Secret Hitler](https://www.secrethitler.com/) di Mike Boxleiter, Tommy Maranges, Max Temkin e Mac Schubert. Questo adattamento digitale italiano usa i ritratti delle carte, ridisegna i tabelloni, automatizza i passaggi segreti e aggiunge il punteggio di ZeroChiacchiere. Gioco e adattamento sono distribuiti con licenza [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

## Deception

Da 4 a 12 giocatori, fino a 14 con un mazzo esteso o almeno un ruolo di Undercover Allies. Ogni turno di ZeroChiacchiere corrisponde a un caso. In **Impostazioni partita** scegli la difficoltà, il mazzo, i ruoli facoltativi, gli eventi e la durata di ogni presentazione. Il [mazzo base](./deception-carte.json) contiene 90 strumenti blu e 200 indizi rossi. Puoi aggiungere le 144 carte di Undercover Allies oppure tutte le [327 carte extra](./deception-extra.json), comprese le promo. Puoi scegliere i ruoli dell’espansione indipendentemente dal mazzo.

### Il crimine

Aprite **Il tuo ruolo segreto** sul telefono, tenendolo lontano dagli sguardi degli altri. Il medico legale è pubblico. Tutti gli altri hanno un distintivo e carte visibili a tutti, quattro per colore in modalità standard, tre in facile o cinque in difficile. L’assassino sceglie in privato uno dei propri strumenti e un proprio indizio e conferma il crimine. Sono l’arma e la prova chiave.

Da sei giocatori si possono aggiungere il complice oppure il complice e il testimone insieme. Il complice conosce l’assassino e la soluzione. Il testimone vede i nomi dei due colpevoli senza conoscerne i ruoli esatti né le carte scelte.

### Ruoli di Undercover Allies

In **Impostazioni partita → Deception → Ruoli di Undercover Allies** puoi attivare i tre ruoli separatamente. Sono disattivati all’inizio e sostituiscono altrettanti investigatori. L’app usa come soglie le dimensioni dei gruppi consigliate nel [regolamento dell’espansione](https://gamers-hq.de/media/pdf/76/0b/6f/deception_undercover_allies_rules.pdf#page=2). Tenete segreto il vostro ruolo fino al verdetto.

| Ruolo | Quando entra | Cosa può fare | Vince con |
| --- | --- | --- | --- |
| Guardia del corpo | Da 6, con il testimone | Dopo la scelta del crimine vede sul telefono chi proteggere. Può sviare i sospetti per evitare il capovolgimento. Il testimone non sa chi lo protegge. | Investigatori |
| Tecnico di laboratorio | Da 7 | Può analizzare uno strumento o un indizio di qualsiasi giocatore. Solo il tecnico vede se la carta fa parte della soluzione. L’analisi è facoltativa e non richiede un distintivo. | Investigatori |
| Infiltrato | Da 8 | Ritira un distintivo ancora disponibile, anche il proprio. Ignora chi siano l’assassino e il complice e quali carte siano state scelte. | Assassino |

Dopo le prime presentazioni e prima del secondo giro, tenete coperti i telefoni. Nella **fase degli alleati** agisce prima il tecnico, poi l’infiltrato, se presenti. I tentativi di soluzione sono sospesi durante queste azioni. Il tecnico ritrova l’esito in **Il tuo ruolo segreto**. Sullo schermo comune compare solo chi ha perso il distintivo. Se era l’ultimo, il caso finisce subito.

### Tre giri di indagini

1. Il medico guarda la soluzione, sceglie una delle quattro tessere luogo e riceve anche la causa del decesso e quattro scenari casuali. Tocca una voce per tessera, nell’ordine che preferisce. Il numero sul segnalino indica quando è stato piazzato. Una volta piazzato resta fisso. Il medico non può suggerire nulla a parole o a gesti.
2. Dal primo segnalino potete discutere. Dopo il sesto il medico avvia le presentazioni. Parlate a turno, in ordine di ingresso a partire da chi segue il medico. Avete 30 secondi a testa, salvo modifiche in lobby. Premete **Ho finito** per passare la parola prima della scadenza.
3. Nel secondo e terzo giro il medico sostituisce una tessera scenario, conservando luogo e causa del decesso, e piazza un nuovo segnalino. Seguono discussione e presentazioni.

Con la variante **Tessere evento**, dal secondo giro si può pescare uno dei sei [eventi](./deception.json). Seguite le istruzioni sul telefono. Il conto alla rovescia fa cambiare due tessere e chiude il caso dopo le presentazioni di quel giro. Un indizio utile permette di scegliere tra cinque tessere. Questi due eventi consentono di sostituire anche luogo o causa. Gli altri fanno cambiare un segnalino, scegliere una tessera al testimone, escludere un indizio a testa o concedono un tentativo gratuito a chi ha risolto il caso precedente. Se manca il giocatore richiesto, si pesca di nuovo.

### Verdetto

Dopo la scelta dell’assassino, tutti tranne il medico, compresi i colpevoli, possono tentare una volta di risolvere il caso. È l’unica interruzione ammessa durante le presentazioni. Seleziona un’arma e una prova della stessa persona, diversa da te, e conferma con **Usa il distintivo**. Solo la conferma vale come tentativo. Un errore riceve un semplice «No». Perdi il distintivo ma puoi ancora discutere e presentare.

Se finiscono i distintivi o termina l’ultima presentazione senza soluzione, vincono l’assassino e i suoi eventuali alleati, complice e infiltrato. Se qualcuno trova entrambe le carte, vincono il medico e gli investigatori, inclusi testimone, guardia del corpo e tecnico. Quando è presente il testimone, l’assassino può ancora ribaltare il verdetto consultandosi con il complice e identificandolo con un unico tentativo.

Ogni vincitore guadagna **300 punti**. L’host conferma il passaggio alla classifica. Se un partecipante viene rimosso durante il caso, il turno si annulla senza punti.

## Codenames

In **Impostazioni partita** scegli **Codenames**, la modalità e il mazzo. Un turno della partita di ZeroChiacchiere corrisponde a un tabellone completo. Il [catalogo locale](./codenames.json) include 13 mazzi con 3.193 carte. Il mazzo Base ha 400 carte in italiano, inglese, spagnolo, francese, tedesco, cinese e russo. Gli altri 12 mazzi sono disponibili in italiano e inglese. I nomi dei mazzi indicano solo le parole usate. Anche il mazzo Duet segue le regole descritte qui.

**Lingua delle carte**. Il mazzo è comune. Dal menu in alto ogni giocatore sceglie la lingua da visualizzare, anche durante il turno. La preferenza resta nel browser e vale anche per le partite successive. Lo schermo comune ha un selettore indipendente. Se manca la traduzione scelta, vedrai le carte in italiano. Le posizioni e le identità coincidono per tutti. Concordate una lingua per gli indizi, che restano come li avete scritti. Il controllo automatico considera le parole visibili in tutte le lingue del mazzo.

**Da 4 a 16 giocatori** il gioco forma due squadre casuali bilanciate. Decidete chi dà gli indizi e fategli premere **Diventa capo spia**. Solo i due capi spia vedono la chiave sui telefoni. La squadra iniziale ha 9 agenti, l’altra 8. Fra le 25 carte ci sono anche 7 civili e un assassino. Il triangolo indica i rossi, il cerchio i blu, il rombo i civili e la croce l’assassino.

1. Il capo spia scrive una sola parola legata al significato di una o più carte e indica quante sono. Evitate riferimenti alla posizione, all’ortografia e a parti o derivati delle parole ancora da scoprire. Il gioco blocca le corrispondenze dirette. Per i casi dubbi decidete insieme. Prima del primo tentativo il capo spia può annullare un indizio irregolare e perdere il turno. Gli avversari possono allora coprire un loro agente prima di dare l’indizio.
2. Gli agenti discutono e uno di loro tocca una carta e conferma. La selezione resta privata fino alla conferma. Serve almeno un tentativo. Dopo ogni risposta corretta potete passare oppure proseguire, fino a un tentativo in più del numero indicato. Potete anche recuperare indizi precedenti.
3. Con **0** nessun bersaglio è collegato all’indizio. Con **∞** il capo spia tiene segreto il numero di parole collegate. Entrambe le opzioni consentono tentativi illimitati.
4. Un civile o un avversario chiude il turno. Vince la prima squadra che scopre tutti i propri agenti, anche se gli avversari hanno scoperto l’ultimo. Chi tocca l’assassino perde subito.

**In tre** il gioco sorteggia un agente comune alle due squadre. Gli altri due giocatori sono i capi spia. **In due**, o scegliendo la cooperativa per il gruppo, siete tutti rossi. Dopo ogni turno il capo spia copre una carta blu a sua scelta. Se finite prima dei blu, il punteggio cooperativo è il numero di carte blu rimaste, da 1 a 8.

Ogni vincitore guadagna 300 punti in classifica. In tre l’agente comune li riceve insieme al capo spia vincitore. La partita è senza timer e l’host conferma risultati e classifica. Una rimozione durante il gioco annulla il tabellone senza assegnare punti.

## Wavelength

In **Impostazioni partita** scegli Wavelength. Un turno comprende una partita completa. In modalità automatica si gioca in cooperativa con 2 o 3 persone e in due squadre equilibrate con 4–16. Puoi scegliere la cooperativa per tutto il gruppo anche da 4 in su. Il tetto di 16 dipende dalla stanza. Se inserisci altri minigiochi, valgono anche i loro limiti.

Il [mazzo](./wavelength.json) contiene 168 coppie base e 84 avanzate. Puoi usare tutte le carte oppure scegliere una delle due raccolte. Le carte sono in italiano, con inglese e spagnolo selezionabili. Ogni pesca abbina due coppie casuali come facce di una carta. Le coppie escono senza ripetizioni fino a esaurimento del mazzo scelto.

**Si gioca senza timer.** Ogni fase termina quando chi è di turno conferma dal telefono. In lobby puoi selezionare **Attiva timer per le squadre** e impostare i tempi del quadrante e del pronostico. Le fasi del Sensitivo, il risultato e la classifica restano sempre senza scadenza.

1. **Carta.** Il Sensitivo sceglie una delle due facce sul telefono. Può cambiare idea fino a quando preme **Conferma carta**. Tutti vedono i due estremi scelti.
2. **Indizio.** Solo il Sensitivo vede il bersaglio estratto a caso. Dice a voce una cosa che si collochi fra gli estremi proprio dove cade il centro. Per esempio, tra caldo e freddo può dire «caffè». Deve essere una sola idea, pertinente e già esistente, anche di fantasia. Evita le parole della carta, i sinonimi e i numeri per indicare la posizione. I nomi propri possono contenere numeri. Dopo aver parlato il Sensitivo preme **Ho dato l’indizio** e resta in silenzio, senza gesti né spiegazioni.
3. **Quadrante.** I compagni discutono senza usare percentuali. Tutti possono trascinare la lancetta o toccare il quadrante. Al rilascio la posizione si aggiorna per tutti. Le frecce permettono piccole correzioni. Un compagno preme **Conferma** per bloccarla quando la squadra è d’accordo.
4. **Pronostico, solo a squadre.** Gli avversari decidono se il centro è a sinistra o a destra della lancetta. Vale il primo pronostico confermato con **Conferma pronostico**.
5. **Rivelazione.** Il quadrante si scopre. I settori valgono 2, 3, 4, 3 e 2 punti. Su un confine si applica il valore più alto. Fuori bersaglio si fanno zero punti. Un pronostico giusto vale 1 punto, salvo un centro da 4. Il Sensitivo preme **Prossima mano** quando tutti hanno visto il risultato. A fine turno può avviare il turno successivo o mostrare la classifica. Se si scollega, può confermare l’host o, in sua assenza, un altro giocatore connesso. Sulla classifica è l’host a premere **Continua**.

Con il **timer opzionale**, il quadrante parte da 60 secondi e il pronostico da 15. Allo scadere conta l’ultima posizione condivisa della lancetta o la prima selezione ancora attiva fra gli avversari. Se nessuno ha mosso o confermato la lancetta la mano vale zero. Senza pronostico gli avversari non ricevono punti.

**A squadre.** I Corallo iniziano a 0 e gli Azzurri a 1. Le squadre si alternano e cambiano Sensitivo a ogni mano. Se la squadra di turno fa centro ed è ancora in svantaggio, gioca subito un’altra mano. Appena una squadra raggiunge o supera 10 punti vince chi è in testa. In parità si gioca una mano per parte, includendo i pronostici, e si ripete finché c’è un vincitore.

**In cooperativa.** Partite con sette carte e alternate il Sensitivo. Saltate il pronostico. Il centro vale 3 punti e aggiunge una carta bonus. Quando le carte finiscono, da 16 punti in su avete vinto.

| Punti | Giudizio |
| --- | --- |
| 0–3 | Avete inserito la spina? |
| 4–6 | Provate a spegnere e riaccendere |
| 7–9 | Soffiate sotto il dispositivo |
| 10–12 | Niente male! |
| 13–15 | Ci siete quasi! |
| 16–18 | Avete vinto! |
| 19–21 | Sulla stessa lunghezza d’onda! |
| 22–24 | Menti galattiche! |
| 25 e oltre | 🤯 🤯 🤯 |

**Classifica di ZeroChiacchiere.** Ogni vincitore riceve 300 punti. In cooperativa il premio va a tutti se il gruppo vince. La partita si interrompe senza premi se dopo una rimozione una squadra resta con meno di due persone, oppure se nella sfida a squadre nessuno muove o conferma la lancetta per due mani consecutive.

## Preferiresti

Cinque dilemmi alternano domande standard e **La Cavia**. Nelle domande standard la maggioranza guadagna punti; una minoranza abbastanza piccola può essere premiata e il dissidente solitario riceve una penalità configurabile. Se tutti scelgono la stessa opzione non si assegnano punti. In caso di spaccatura due difensori parlano a turno, poi gli altri rivotano. Un rivoto in parità non assegna premi.

Con i valori iniziali la maggioranza vale 100 punti, la minoranza di almeno due persone e fino al 25% dei voti validi vale 250, e il dissidente solitario perde 100 punti. Il primo voto ricevuto dal server per la maggioranza ottiene 50 punti extra. Nel dibattito il difensore della parte vincente riceve 300 punti e gli altri votanti della parte vincente 150.

Nella Cavia un giocatore sceglie per sé e gli altri provano a indovinarlo. La cavia guadagna punti se una parte del gruppo indovina. Chi scommette può modificare anche **ALL-IN** fino alla conferma o alla scadenza. La vincita base viene moltiplicata, mentre una scommessa perdente costa il premio base. Le risposte mancanti comportano la penalità AFK. Chi indovina riceve 150 punti e il primo a indovinare riceve altri 50. La cavia riceve 250 punti se indovina fra il 30% e il 70% delle previsioni valide, zero se indovinano tutti e −50 se non indovina nessuno; se non ci sono previsioni valide riceve zero. Se la cavia non risponde, le previsioni non assegnano punti. Nel rivoto si può scommettere di nuovo; una parità annulla le scommesse di quella fase.

## Obiezione!

Un giudice, due squadre e una tesi da sostenere o smontare ad alta voce. I ruoli corrispondono a Dio (giudice), Hitler (attacco) e Gandhi (difesa) nel regolamento di [Dio, Hitler e Gandhi entrano in un bar…](https://www.asmodee.it/product/dio-hitler-e-gandhi-entrano-in-un-bar/). Il ruolo assegnato può essere l’opposto di ciò che pensi.

In lobby scegli **Da bar** (predefinito), **Senza filtri** (18+, sesso, satira e volgarità) o **Entrambi**. Le 80 carte sono scritte in italiano per ZeroChiacchiere. Alcuni temi si ispirano a esempi di [Debatable](https://www.mindmade.com/debatable/index.php) e alla sua espansione per adulti. Le carte già uscite restano fuori fino a esaurimento del mazzo selezionato.

Ogni turno è una gara a 5 carte, modificabile da 1 a 10. Il giudice e le squadre restano gli stessi fino alla fine del turno. Puoi assegnarli in lobby. A ogni turno il gioco sorteggia i ruoli lasciati su **Auto**, bilancia i posti liberi e azzera carte e aiuti. Se manca qualcuno completa i ruoli necessari fra i presenti. Con la configurazione iniziale bastano tre persone se tutti i round sono di Obiezione!

1. **Ruoli · 15 s.** Il gioco estrae una tesi e un criterio fra umorismo, dialettica, discorso ispirato, prontezza e improvvisazione. Con la prontezza conta soltanto la velocità. Con l’improvvisazione il giudice sceglie cosa premiare. Il giudice legge la tesi e decide chi attacca. Se il tempo scade, attacca A sulle carte dispari e B sulle pari.
2. **Preparazione · 15 s.** Ciascuna squadra parte con 3 aiuti, configurabili da 0 a 5. Solo la prima che tocca **Chiedi aiuto** spende un gettone e vede entrambi gli spunti sui propri telefoni durante la preparazione e il dibattito.
3. **Dibattito · 120 s per squadra e carta.** Il giudice dà il via oppure si parte allo scadere del tempo. Parla prima l’attacco, poi la difesa. Le squadre alternano tre interventi da 40 secondi ciascuna. Puoi scegliere da uno a tre interventi per squadra, tutti di uguale durata. Il giudice può chiudere un intervento in anticipo.
4. **Verdetto · 20 s.** Il giudice valuta soltanto il criterio estratto e assegna la carta. Allo zero vale l’ultima selezione. Senza scelta si scarta la carta. Dopo due verdetti mancati di fila il turno finisce. Il turno si interrompe anche se viene rimosso il giudice o se una squadra resta senza giocatori.

La prima squadra che raggiunge il traguardo vince il turno. Per la classifica generale ogni carta vale **100 punti** per ciascun componente della squadra vincitrice e **50 punti** per il giudice. Puoi cambiare entrambi i valori in `games.obiezione` nella configurazione locale.

## Bunny Hops

Due squadre casuali affrontano mimo, descrizione e canzoni in ordine casuale. Ogni prova prevede un turno di 60 secondi per squadra, preceduto da 10 secondi di preparazione. Un suggeritore diverso per prova vede la carta sul proprio telefono e aiuta i compagni a indovinare; usa **Indovinata**, **Passa** e, se serve, **Annulla ultima**. Le squadre controllano insieme la correttezza degli indizi. Il timer continua durante le contestazioni.

Nel mimo sono ammessi solo gesti ed espressioni, senza suoni, parole, oggetti o lettere. Nella descrizione non si pronunciano soluzione, sue parti o derivati, e non si usano gesti, suoni, traduzioni o indizi sulle lettere. Nelle canzoni si canticchia la melodia senza parole, gesti, oggetti o registrazioni. Non si mostra la carta ai compagni. Piccole variazioni equivalenti della risposta sono valide. I passaggi sono illimitati.

Per ogni prova, la squadra che indovina più carte riceve 3 punti squadra; in parità con almeno una risposta ciascuna riceve 1 punto. Una parità a zero non assegna punti. Al termine, ogni componente della squadra vincitrice riceve 300 punti individuali; la squadra sconfitta riceve 125 punti a persona se ha indovinato almeno una carta nel round. In parità ogni squadra con almeno una risposta riceve 200 punti a persona. Se entrambe sono a zero non si assegnano punti. Se alla conclusione una squadra ha meno di due giocatori connessi il round è annullato. Se il suggeritore viene rimosso, un compagno connesso prende il suo posto.

Di base si gioca con il mazzo ufficiale. Nelle impostazioni di ciascun round, l’host può selezionare **zerochiacchiere+** per mescolare le [carte extra](./bunny-zerochiacchiere-plus.json) alle prove di mimo e descrizione. Le canzoni restano invariate.

I mazzi si modificano in [bunny-decks.json](./bunny-decks.json): `mimo`, `descrizione` e `suoni` sono semplici liste di stringhe. Aggiungi o rimuovi voci mantenendo il formato JSON, poi riavvia il server. Le canzoni indicano titolo e interprete solo per aiutare il suggeritore: non servono testi. I mazzi includono contenuti volgari e sessuali. Le carte non si ripetono nel round; se un mazzo si esaurisce, quel turno non propone altre carte.

## L’Infame tra Noi

Una notte, una discussione e una votazione compongono il round. I ruoli sono segreti: gli Infami si conoscono, il Guardone controlla la fazione di un altro giocatore e lo Scambiaruoli scambia i ruoli finali di due persone. Lo Scemo vince se viene giustiziato. La notte termina quando tutti confermano o quando scade il timer. Le azioni mancanti vengono saltate. Le informazioni del Guardone riguardano i ruoli iniziali; le vittorie dipendono dai ruoli finali.

Il numero di giustiziati e la composizione dei ruoli dipendono dai partecipanti e sono configurabili nella tabella `games.infame.roleTable`. Si può votare anche sé stessi. Se c’è parità sul limite, segue un ballottaggio; un’ulteriore parità viene risolta a sorte. Senza voti iniziali validi non viene giustiziato nessuno. Se viene giustiziato uno Scemo, vince solo lo Scemo giustiziato (400 punti); altrimenti, se viene giustiziato almeno un Infame vincono gli innocenti, inclusi Guardone e Scambiaruoli (250 punti ciascuno). Se non viene giustiziato alcun Infame vincono gli Infami (300 punti ciascuno). Chi non vota nella prima votazione riceve la penalità AFK; chi vota un Infame giustiziato nella prima votazione o nel ballottaggio ottiene il bonus Cecchino quando vincono gli innocenti.

## L’Impostore

L’host può scegliere **Da bar** (predefinito), **Senza filtri** (18+) o **Entrambi**. Ogni turno usa una carta di [impostore.json](./impostore.json), con categoria pubblica e parola o frase segreta. Lo schermo comune mostra quanti impostori ci sono. Ogni impostore conosce solo il proprio ruolo e la categoria. Gli altri giocatori vedono anche la parola. Le carte già uscite restano fuori fino a esaurimento del mazzo selezionato, anche fra rivincite.

| Giocatori al via del turno | Impostori | Giri di indizi |
| --- | ---: | ---: |
| 4–6 | 1 | 3 |
| 7–10 | 2 | 2 |
| 11–14 | 3 | 2 |
| 15–16 | 4 | 2 |

1. **Indizi · 15 s a testa in ogni giro.** Ogni giocatore dà un indizio breve ad alta voce per giro. L’ordine iniziale è casuale e la prima persona cambia a ogni giro. Evitate la parola segreta, parti della risposta e derivati. Premete **Ho dato l’indizio** per passare la parola. Gli impostori possono improvvisare usando la categoria e gli indizi già sentiti.
2. **Discussione · 40 s.** Dopo l’ultimo giro, confrontate gli indizi e spiegate chi sospettate. Tenete la soluzione e il telefono per voi.
3. **Voto segreto · 20 s.** Tutti possono votare un’altra persona. Se il più votato è un innocente, vincono gli impostori. Senza voti il turno vale zero punti.
4. **Ballottaggio in caso di parità.** I sospettati a pari merito in testa danno un indizio supplementare di una sola parola ciascuno, con 15 secondi a testa. Solo gli altri giocatori rivotano fra quei sospettati, con 20 secondi per decidere. Se il ballottaggio finisce di nuovo in parità o resta senza voti, vincono gli impostori.
5. **Ultimo tentativo · 15 s.** Se il più votato nella votazione decisiva è un impostore, solo lui prova a indovinare la parola scrivendola sul telefono. Il gioco accetta le risposte equivalenti previste dalla carta e ignora maiuscole, accenti e punteggiatura. Un tentativo corretto salva tutta la squadra degli impostori. Un errore o lo scadere del tempo chiude il turno.

Se vincono gli impostori, prendono **300 punti a testa**. Se l’impostore accusato fallisce il tentativo, ogni innocente che lo ha votato nella votazione decisiva prende **200 punti**. Alla fine sono rivelati parola, impostori e conteggio della votazione decisiva. Per giocare altre carte nello stesso round, aumenta **Turni per round**.

## La Ghigliottina

La finale conclude la sequenza predefinita, ma può essere collocata diversamente nelle impostazioni. Fino a sei giocatori partecipano tutti; da sette a undici accedono i primi tre, e da dodici in poi i primi quattro. I pari merito sulla soglia accedono tutti. Ogni partecipante può puntare fino al 50% del proprio punteggio positivo, arrotondato per difetto; la puntata viene scelta prima di vedere la domanda.

I finalisti rispondono allo stesso quiz: una risposta corretta assegna 300 punti base più la puntata, una risposta errata fa perdere la puntata. Gli altri puntano sulla risposta corretta di un finalista e scelgono un finalista da sabotare: il sabotaggio dimezza il suo premio base, senza modificare la puntata. Più sabotaggi sulla stessa persona non si sommano. Una puntata su un finalista che non risponde viene restituita; un finalista assente riceve la normale penalità AFK. Le puntate non inviate valgono zero. Il moltiplicatore del premio base, i limiti, i tempi e il premio sono configurabili in `games.finale`.
