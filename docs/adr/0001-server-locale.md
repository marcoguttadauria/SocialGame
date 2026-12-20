# Una stanza per processo, con il Mac come arbitro

Per poter giocare sullo stesso Wi-Fi anche senza Internet, un processo Node.js sul Mac mantiene in memoria la stanza e decide tempi, voti validi e punteggi. Host e telefoni sono due viste web sincronizzate via WebSocket. Solo il browser locale può comandare l'host e la riconnessione recupera lo stato finché il processo resta acceso.
