# Ricerca per i mazzi Trivia

## Cinema, serie TV e musica

I quiz tematici hanno suggerito opere e soggetti da esplorare. Le carte usano domande e opzioni scritte in italiano, con una fonte per verificare la soluzione. Tra gli spunti per i mazzi a difficoltà crescente ci sono i personaggi di «Alla ricerca di Nemo», gli album di Madonna, la filmografia dello Studio Ghibli e l’albo degli Oscar. [FunTrivia, «Finding Nemo»](https://www.funtrivia.com/trivia-quiz/Movies/Finding-Nemo-Characters-134910.html) · [JetPunk, «Madonna Songs»](https://www.jetpunk.com/user-quizzes/34294/madonna-songs) · [JetPunk, «Film Studio Ghibli»](https://www.jetpunk.com/user-quizzes/1995698/film-studio-ghibli) · [JetPunk, «Oscar Best Pictures»](https://www.jetpunk.com/quizzes/name-best-picture-winners)

I riferimenti alle cerimonie indicano l’anno in cui è stato assegnato il premio. Nel 1929 «Ali» vinse nella categoria «Outstanding Picture» e «Aurora» in «Unique and Artistic Picture». L’Oscar alla colonna sonora di «La vita è bella» andò a Nicola Piovani nel 1999. «La città incantata» vinse nel 2003. [Academy, 1929](https://www.oscars.org/oscars/ceremonies/1929) · [Academy, 1999](https://www.oscars.org/oscars/ceremonies/1999) · [Academy, 2003](https://www.oscars.org/oscars/ceremonies/2003)

Per il mazzo divertente la battuta parte dalla premessa verificata. In «Barbie» il mestiere dichiarato di Ken è «spiaggia», mentre in «Boris 4» Stanis si prende il ruolo di protagonista nella serie che produce, «Vita di Gesù». Alla prima di «4′33″» di John Cage, il pianista non suonò alcuna nota e rimasero udibili i suoni dell’ambiente. [Sceneggiatura di «Barbie»](https://wbpads.s3.us-east-1.amazonaws.com/academy2023/scripts/BazSTyWBSrZxABmTheW1107/barbie_final_shooting_script.pdf#page=11) · [Disney+, «Boris»](https://www.disneyplus.com/it-it/browse/entity-94c9aa13-61a2-4ef8-816a-04d015664a7f) · [MoMA, partitura di «4′33″»](https://www.moma.org/collection/works/163616)

## Stato della raccolta

La raccolta in [trivia-domande-bozza.json](./trivia-domande-bozza.json) contiene 1.200 carte, 50 per ogni combinazione di mazzo e categoria. Ogni carta riporta quattro opzioni, l’indice della soluzione, una spiegazione e i riferimenti. La revisione editoriale comprende il confronto di domanda, risposta e spiegazione con il passaggio pertinente della fonte. Le schede che rimandano a raccolte generali richiedono ancora un controllo puntuale.

Il confronto fra le carte include anche le domande formulate al contrario. La carta sulla traversata delle Alpi ripeteva lo stesso fatto su Annibale ed è stata sostituita con una domanda su Archimede a Siracusa. Le due carte lituane trattano ora fatti distinti, la confluenza dei fiumi a Kaunas e il porto sulla laguna dei Curi. [Polibio, *Storie*, libro VIII](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Polybius/8%2A.html) · [Kaunas IN, castello di Kaunas](https://kaunasin.lt/en/locations/kaunas-castle/) · [Autorità portuale di Klaipėda](https://portofklaipeda.lt/en/port/worth-a-visit/)

Il [registro di revisione](./trivia-revisione.tsv) conserva lo stato di ogni carta. Per riprendere il lavoro, esegui `node scripts/trivia-revisione.mjs --aperte`. L’elenco include le schede parziali, quelle ancora da verificare e quelle modificate dopo il controllo.

Dopo aver controllato ogni carta, registra subito l’esito con `node scripts/trivia-revisione.mjs --registra ID verificata "Pagina, sezione o altro riscontro"`. Usa `parziale` se manca una conferma e annota che cosa resta aperto. Se sostituisci un doppione, registra il riscontro della nuova domanda dopo averla salvata nella raccolta.

Per geografia sono stati consultati quiz di JetPunk, FunTrivia e Mapcade, confrontando i fatti con fonti tra cui UNESCO, autorità locali e carte geografiche. Il mazzo divertente include luoghi e curiosità connesse a geografia, animali e attrazioni. [JetPunk, geografia](https://www.jetpunk.com/tags/geography) · [FunTrivia, nomi insoliti](https://www.funtrivia.com/trivia-quiz/Geography/Strange-and-Unusual-Place-Names-323033.html) · [Mapcade, Odd Places](https://mapcade.app/play/odd-places/) · [UNESCO, Patrimonio mondiale](https://whc.unesco.org/en/list)
