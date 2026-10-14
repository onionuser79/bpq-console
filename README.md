# ALNODE Console

Console web locale per BPQ32, con backend Node.js e interfaccia HTML/CSS/JavaScript. Le pagine BPQ non vengono incorporate nell'interfaccia.

## Avvio

Richiede Windows, Node.js 20 o successivo e BPQ32 attivo sullo stesso computer.

```powershell
node server.mjs
```

Aprire http://127.0.0.1:8090 oppure http://IP-DEL-PC:8090 sulla rete locale. La porta del pannello può essere impostata con la variabile BPQ_CONSOLE_PORT.

Il progetto è configurato per la stazione IU2EUG: legge BPQ32.cfg e i dati BPQ da %APPDATA%/BPQ32. L'accesso usa le credenziali Telnet dell'account sysop IU2EUG, lette sul server. Password e configurazioni della stazione non sono incluse nel repository.

Connessioni locali richieste:

| Servizio | Porta |
| --- | --- |
| Interfaccia HTTP BPQ | 8080 |
| Telnet BPQ / chat | 8100 |
| BPQTermTCP / monitor FBB | 8101 |
| Pannello web | 8090 |
| Syslog VARA, UDP loopback | 18514 |

Start-Console.ps1 avvia il pannello in background evitando una seconda istanza sulla porta 8090. Gli script Start-Console.ps1 e Enable-LAN.ps1 contengono il percorso Node di questo PC: adattarlo per altre installazioni. Enable-LAN.ps1 richiede privilegi amministrativi e apre la porta 8090 per la rete 192.168.1.0/24. La task Windows ALNODE-WebConsole presente su questo PC non viene creata automaticamente dal repository.

## Funzioni

- Dashboard scura con stato radio, CAT e VARA, chiamante/chiamato, CPU del PC e di VARA, SNR, grafici e modalità schermo intero.
- BBS e Winlink con elenco sopra e lettura sotto, scorrimento indipendente, ricerca, filtri, composizione, risposta e cancellazione.
- Date e ore convertite nella timezone del browser, indicata come offset UTC. Quando BPQ omette l'anno, viene ricostruito usando i riferimenti temporali del messaggio.
- Aggiornamento manuale Winlink tramite il profilo RMS via Internet e avvio del forwarding configurato verso IW2OHX.
- Chat Telnet nativa con utenti, stanze, collegamenti, messaggi pubblici e privati, scorrimento automatico e indicatore di nuovi messaggi.
- Monitor BPQTermTCP con traffico RX/TX, porte, frame di controllo e NODES, ricerca, pausa e download TXT.
- Notifiche per nuovi bollettini e posta, con suono disattivabile. Operano mentre il pannello è aperto; il suono richiede un gesto nel browser.
- Allegati B2: download e anteprime immagini, PDF tramite PDF.js locale e testo. HTML e SVG sono mostrati come testo. Messaggi 7plus scaricabili, senza ricostruzione automatica delle parti.

Il KPI bitrate legge i comandi BITRATE del syslog nativo VARA, con direzione TX/RX, senza una seconda connessione TCP al modem. Configurare VARA con Syslog abilitato, host 127.0.0.1, porta UDP 18514 e CommandsLog attivo. Il ricevitore locale è verificato; il valore BITRATE effettivo deve ancora essere verificato durante una sessione radio. A riposo mostra zero; durante una sessione senza dato mostra velocità non disponibile. SNR viene da BPQ e non è una misura continua.

## Dati e sicurezza

Il pannello è amministrativo e destinato al PC e alla LAN fidata. Non esporre direttamente la porta HTTP su Internet. Include sessioni HttpOnly/SameSite, controlli Origin/CSRF e host limitati a loopback e indirizzi LAN privati. Dopo il riavvio del server occorre accedere di nuovo.

Lettura e scrittura dei messaggi passano dall'interfaccia BPQ. I file .mes vengono letti per gli allegati; DIRMES.SYS e i file dei messaggi non sono modificati direttamente. Elimina marca il messaggio K nella BBS locale: non richiama email già consegnate al CMS. Inviate indica inoltro al CMS, non lettura del destinatario.

La chat usa una sessione condivisa IU2EUG; conserva fino a 300 eventi in memoria. Il monitor conserva fino a 1000 frame in memoria e viene avviato dal suo pulsante. Entrambi si disconnettono dopo due minuti senza polling. Telemetria e payload syslog non sono archiviati dal pannello.

I log di runtime, le credenziali, le configurazioni BPQ/VARA e i messaggi della BBS sono esclusi da Git. Il progetto non contiene BPQ32 o VARA e richiede la configurazione della stazione già operativa.

## Verifica

```powershell
node --test test.mjs
```

I test coprono parsing BPQ, allegati binari, classificazione della posta Winlink, stato CMS, notifiche, chat, monitor, bitrate VARA e timestamp.

PDF.js e le risorse font/CMap incluse mantengono le proprie licenze in public/vendor/pdfjs.
