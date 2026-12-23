# I · Integrazione di Panico totale

| Campo | Valore |
|---|---|
| Data | 22 dicembre 2026 |
| Ramo e revisione di partenza | `master`, `89bb9a20453d44657af8d9c325753fb1459e6d7d`, con la consegna locale F0 e G03. |
| Stato | G03 integrato nel catalogo LAN e Worker. |
| Consegna | Modifiche nella copia di lavoro. |

**Gioco integrato** · [Panico totale](../panico_totale.md), chiave `panico_totale`. È selezionabile in Impostazioni partita, anche in più round consecutivi, e in Modalità test. L’ordine predefinito resta quello di partenza. [Configurazione](../../../config.default.json) · [Esiti del proprietario G03](G03.md)

- [Configurazione e migrazione](../../../src/config.ts). `rulesVersion: 1` è l’unico parametro G03. Una configurazione precedente riceve il valore in memoria e conserva ordine e personalizzazioni. Il collaudo usa copie temporanee. [Test di configurazione](../../../tests/arcade/panico_totale/config.test.ts)
- [Room](../../../src/room.ts) usa `arcadeGame(definition)`. [Impostazioni partita](../../../src/match-settings.ts) salva `seconds: {}`. Il modulo accetta `0` per disattivare il conto alla rovescia fra le fasi. La guida mostra il limite fisso di 54 s. In rivelazione compaiono i successi per giocatore e il delta in punti.
- [Presentazione](../../../web/arcade/panico_totale/index.ts) registrata in [app](../../../web/app.ts) e usata da [guida](../../../web/game-guide.ts), [grafica](../../../web/game-art.ts) e [viste](../../../web/views.ts). Aggiornate le [regole](../../../regole.md#panico-totale), il [README](../../../README.md) e la [macchina a stati](../../../state_machine.md).

## Verifiche

Ambiente macOS arm64, Node 26.9.0, npm 11.19.1, Chromium Playwright headless, cf 1.2.0 e Vite 8.4.4. I collaudi usano porte effimere di loopback.

| Comando o prova | Esito |
|---|---|
| `npm test` | 104 passati su 104. Inclusi compatibilità della configurazione, rifiuto di valori errati, ordine predefinito e selezioni ripetute con `seconds: {}`. |
| `node tests/arcade/panico_totale/runtimes.ts` | Passato con il registro pubblico. LAN, Worker continuo e Worker ripristinato dopo sei espulsioni producono gli stessi risultati. |
| `node tests/test-mode-browser.ts` e `node tests/arcade/panico_totale/browser.ts` | Passati. Catalogo esistente, quattro selezioni virtuali, guida, audio con mute, gesti, movimento ridotto e nodi preservati sui frame. |
| `npm run test:browser` | Passato con le regressioni precedenti e la [partita mista](../../../tests/arcade/panico_totale/public-browser.ts) Trivia → Panico totale → Panico totale → La Ghigliottina. Due `roundId` G03 distinti, accredito di 60 punti in ciascuno, podio e ritorno in lobby. Seconda partita con solo G03 fino al podio e nuovo azzeramento. |
| `npm run build` e `npm run cloudflare -- check` | Passati. Tipi, bundle browser e pacchetto Worker in dry-run. |
| `PORT=0 npm start` | Passato su `127.0.0.1:57141`. HTTP 200, bundle pubblico, G03 selezionabile in test, avvio e ritorno in lobby. |
| `npm run cloudflare -- dev --host 127.0.0.1 --port 0` | Passato su `127.0.0.1:56198`. Login host, bundle pubblico, selezione G03, stato arcade e ritorno in lobby. |

## Passaggio a Q

Q deve ancora provare dispositivi fisici, rete reale, ritardi simulati e carico massimo con 16 controller. Le misure di fps, latenza di conferma e costo lato Worker restano da raccogliere. La verifica di pubblicazione Cloudflare di questa sessione si ferma al dry-run.

Gli esiti successivi del collaudo su dispositivo fisico e del carico sono nel [resoconto Q](Q.md).
