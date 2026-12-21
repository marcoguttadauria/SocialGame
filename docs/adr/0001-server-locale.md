# Una stanza per processo, con il Mac come arbitro

Per poter giocare sullo stesso Wi-Fi anche senza Internet, un processo Node.js sul Mac mantiene in memoria la stanza e decide tempi, voti validi e punteggi. Host e telefoni sono due viste web sincronizzate via WebSocket. Solo il browser locale può comandare l'host e la riconnessione recupera lo stato finché il processo resta acceso.

## Evoluzione: partita online

La decisione descrive la modalità locale, che resta disponibile. È disponibile anche una modalità online: un Worker Cloudflare serve l'app e un Durable Object per stanza gestisce stato, WebSocket e scadenze. Richiede Internet e non sostituisce il server locale. Per avvio e configurazione consulta il [README](../../README.md).
