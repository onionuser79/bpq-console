# BPQ Console

Pannello web per una stazione BPQ32, con dashboard, BBS, Winlink, chat, monitor e telemetria modem. Backend Node.js senza dipendenze esterne; interfaccia HTML/CSS/JavaScript. Il nominativo, gli alias, il locator e le porte sono letti dalla configurazione della stazione.

## Requisiti

- Windows con PowerShell e Node.js 20 o successivo disponibile nel PATH.
- BPQ32 installato e già in esecuzione, con HTTPPORT configurata nel driver Telnet.
- Almeno un USER Telnet con ruolo sysop. Le credenziali rimangono in BPQ32.cfg.
- BPQMail per la BBS e Winlink; BPQChat e TCPPORT per la chat; FBBPORT per il monitor. Questi servizi sono opzionali.

## Installazione

Scaricare o clonare il repository, aprire PowerShell nella cartella del progetto e avviare BPQ. Verificare prima il rilevamento senza modificare nulla:

```powershell
.\Install.ps1 -CheckOnly
```

L'installer cerca BPQ32.cfg in %APPDATA%\BPQ32 e nelle cartelle dei processi BPQ attivi. Verifica che l'interfaccia HTTP BPQ risponda e mostra porte, applicazioni e profili forwarding rilevati. Se BPQ non risponde, interrompe l'installazione senza creare la configurazione.

Installazione e avvio del pannello:

```powershell
.\Install.ps1
```

Aprire http://127.0.0.1:8090 e accedere con l'utente Telnet sysop selezionato. Il primo sysop è scelto automaticamente; usare -SysopUser quando ce ne sono diversi. Non servono npm install o una compilazione.

Per percorsi o porte diversi e per selezionare il modem e il profilo BBS:

```powershell
.\Install.ps1 -BpqRoot 'D:\BPQ' -Port 8090 -HttpPort 8080 -RadioPort 3 -SysopUser 'sysop' -ForwardPeer 'N1TEST'
```

-RadioPort seleziona una porta modem rilevata; in assenza dell'opzione viene scelta la prima. -ForwardPeer deve corrispondere a un profilo esistente nella BBS. Senza un profilo selezionato il pulsante di forwarding manuale è disabilitato. L'installer non crea profili radio o modifica la configurazione BPQ.

Opzioni aggiuntive:

```powershell
# Avvio automatico al login Windows
.\Install.ps1 -AutoStart

# Accesso dalla sottorete locale, su profilo rete Privato
# Eseguire PowerShell come amministratore per la regola firewall
.\Install.ps1 -EnableLAN
```

-AutoStart registra la task BPQ-WebConsole. -EnableLAN apre soltanto la porta del pannello alla sottorete locale. Per usare entrambe le opzioni: .\Install.ps1 -AutoStart -EnableLAN. Se PowerShell blocca gli script scaricati, sbloccare i file dopo averne verificato il contenuto, secondo le policy del proprio PC.

La configurazione generata console.config.json contiene percorsi, porte e selezioni, senza password, ed è esclusa da Git. Il percorso Node rilevato viene salvato per l'avvio automatico. È possibile modificare il file e riavviare il solo pannello. BPQ_ROOT e BPQ_CONSOLE_PORT permettono di sovrascrivere cartella dati e porta HTTP del pannello.

## Modem e servizi opzionali

Il progetto non richiede VARA. Con PACTOR o altri driver BPQ mostra la porta selezionata e i dati disponibili nell'interfaccia BPQ. Le informazioni non esposte dal driver restano non disponibili: non vengono simulate. Non vengono inviati comandi CAT specifici per una radio.

Il grafico TRAFFICO BPQ mostra TX/RX in bit/s calcolati dalla variazione dei contatori byte BPQ nel tempo; indica traffico utile effettivo, non il bitrate negoziato dal modem. È disponibile per le porte radio, anche senza VARA. Il grafico CPU VARA è abilitato soltanto quando la porta selezionata usa il driver VARA. La ricezione syslog del bitrate VARA resta disponibile nel backend come diagnostica, ma non alimenta il KPI principale. Per il bitrate, configurare il syslog VARA verso 127.0.0.1 UDP 18514, con CommandsLog attivo; varaSyslogPort nel file locale permette di cambiarne la porta. Non viene aperta una seconda connessione TCP al modem. Per un VARA remoto la CPU locale non è disponibile. Il bitrate deve essere emesso dalla versione VARA utilizzata.

BBS, chat, monitor e Winlink vengono abilitati in base alle applicazioni e alle porte BPQ rilevate. Le API dei servizi assenti sono disabilitate. Winlink richiede CMS=1 e una BBS configurata; Aggiorna mail avvia il profilo RMS via Internet. cmsPeer consente di specificare un nome diverso nel file locale. Non viene installato o configurato automaticamente un gateway Winlink.

## Funzioni e dati

Dashboard scura, schermo intero, stato modem, chiamante/chiamato quando esposti, CPU di sistema, rotte NET/ROM e attività forwarding. BBS e Winlink hanno elenco sopra e lettura sotto, ricerca, composizione, risposta, cancellazione e allegati B2. Anteprime immagini, PDF e testo; HTML/SVG mostrati come testo. I messaggi 7plus multipart vengono ricostruiti automaticamente quando tutte le parti sono disponibili e i controlli CRC sono validi.

Chat nativa con sessione condivisa dell'account sysop selezionato, utenti, stanze, collegamenti e messaggi privati; fino a 300 eventi in memoria. Monitor BPQTermTCP con filtri e download TXT; fino a 1000 frame in memoria. Disconnessione dopo due minuti senza polling.

Date e ore nella timezone del browser. Notifiche per nuovi bollettini e posta mentre il sito è aperto; il suono richiede un gesto nel browser. Lettura e scrittura tramite BPQ, senza modifiche dirette a DIRMES.SYS o ai file .mes. Elimina marca il messaggio K localmente e non richiama email già consegnate al CMS.

## Sicurezza e verifica

Pannello amministrativo per PC e LAN fidata, in HTTP. Non esporre direttamente su Internet. Sessioni HttpOnly/SameSite, controlli Origin/CSRF e host limitati a loopback e indirizzi LAN privati. I log, la configurazione locale e i dati BBS sono esclusi dal repository. PDF.js e font/CMap mantengono le licenze in public/vendor/pdfjs.

```powershell
node --test test.mjs
```

Per riavviare, arrestare soltanto il processo Node di questo pannello ed eseguire Start-Console.ps1. Per rimuovere l'avvio automatico, eliminare la task BPQ-WebConsole. BPQ e il modem continuano a funzionare indipendentemente dal pannello.


## Diario e mappa delle stazioni

Le sezioni Diario e Mappa ricostruiscono fino a 30 giorni dai log BPQ BBS, Chat e CMSAccess, con un massimo di 5000 sessioni. Il diario distingue servizio, direzione, trasporto, esito, frequenza quando registrata, durata del collegamento, SNR, tentativi, contatori TX/RX ed eventi. Filtri per periodo, nominativo, servizio, direzione ed esito; esportazione CSV delle righe filtrate. Si aggiorna ogni 30 secondi quando la sezione è aperta.

I log VARA possono arricchire le sessioni con byte effettivi e picchi TX/RX. Install.ps1 rileva VARAHF.log dal processo VARA locale quando disponibile; in alternativa impostare varaLogPath nel file locale console.config.json. Non è necessario usare VARA: i servizi presenti nei log BPQ rimangono disponibili. I contatori della connessione CMS e quelli radio sono distinti. Messaggi e conteggi sono quelli esplicitamente registrati: dati mancanti rimangono non disponibili. File ruotati, mancanti o incompleti possono impedire di ricostruire l'intera sessione; un esito non registrato non viene considerato riuscito. Per file oltre 16 MB viene letta la parte finale e mostrato un avviso.

La mappa è locale, senza servizi di tile, API key o invio dei log a terzi. Usa i poligoni pubblici [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), inclusi nel progetto. Posizione locale da LOCATOR BPQ; per le stazioni remote selezionare un nominativo e salvare il locator Maidenhead comunicato dalla stazione (4, 6 o 8 caratteri). I locator vengono salvati nel file locale station-locations.json, escluso da Git. I punti rappresentano il centro del locator. Stazioni con lo stesso centro del locator condividono il punto, senza spostamenti artificiali. Il riquadro dettagli permette di selezionarle; non viene disegnata una traccia di distanza zero.

Punti e tracce sono cliccabili, con nominativo, ultimo collegamento nel periodo, servizio, orario e accesso al dettaglio di ogni sessione. Zoom con rotellina del mouse centrato sul cursore, pulsanti zoom e Inquadra rete; trascinamento della mappa e filtro per servizio/periodo. Mostra collegamenti permette di attivare o nascondere le tracce. Le tracce uniscono stazioni e non descrivono il percorso fisico radio o gli hop NET/ROM. Le stazioni senza locator rimangono nell'elenco, senza coordinate inventate.

Il diario espone eventi strutturati, non i log grezzi: password, challenge CMS, contenuto delle email e conversazioni chat non sono restituiti dall'API.

Il tipo di collegamento viene ricostruito anche dai comandi CONNECT con porta numerata e dagli accessi accettati nei log Telnet (orari locali Windows, convertiti in UTC). La correlazione usa nominativo e orario entro 20 secondi ed è indicata nei dettagli. Gli accessi locali sono distinti come Locale / Telnet. Se i log storici non archiviano il mezzo di ingresso, il diario mostra Nodo BPQ oppure Gateway Winlink e spiega il limite nei dettagli; non presume un collegamento radio o Internet. Sulla mappa tali mezzi sono distinti dal colore delle tracce radio e di rete.

## Immagini multipart 7plus

Il lettore individua i blocchi 7plus nei file .mes originali, preservando i byte a 8 bit, e raggruppa le parti per mittente, nome, dimensione, numero di parti, dimensione del blocco e timestamp 7plus. Non usa soltanto il titolo del bollettino: file diversi con lo stesso nome non vengono uniti automaticamente. La decodifica JavaScript verifica CRC primario, CRC secondario, sequenza delle righe, intestazioni e chiusure. Il riferimento di interoperabilità è il formato 7PLUS di Axel Bauda DG1BBQ ([sorgenti originali 2.25](https://ponce.cc/slackware/sources/repo/7pl225sr.zip)); non viene eseguito o distribuito un decoder esterno.

Aprendo una qualsiasi parte completa, il file ricostruito appare fra gli allegati, con anteprima e download; le immagini vengono mostrate direttamente nel lettore e il testo codificato resta espandibile. Sono elencati i messaggi che compongono il gruppo. Parti mancanti o danneggiate bloccano il download del risultato e vengono indicate. Copie valide della stessa parte possono completare righe mancanti; righe discordanti non vengono accettate. Non è implementata la riparazione tramite file COR/ERR.

Sono considerate soltanto le parti attualmente visibili nella BBS. Nessun messaggio viene modificato, scritto o cancellato; i risultati sono conservati in memoria (cache fino a 64 MB). Limite file ricostruito 32 MB, fino a 255 parti, scansione di messaggi fino a 2 MB ciascuno. Il download usa gli stessi controlli di sessione e autorizzazione degli altri allegati.

### Forwarding

La pagina Forwarding presenta i partner in una tabella compatta con sync nella riga. Un click sulla riga (oppure Invio/Spazio da tastiera) apre il dettaglio con regole, script e storico: un solo partner alla volta. Il dettaglio e il focus vengono conservati durante gli aggiornamenti automatici.

La pagina Forwarding legge i profili BBS nativi, le code aggiornate tramite BPQ, le regole TO/AT e gerarchiche, le fasce UTC (oppure locali se abilitate in BPQ), gli intervalli e gli ultimi scambi dai sette file di log BBS più recenti. Radio e Internet sono distinti usando percorso e porte configurate. Il prossimo tentativo è una stima basata sui log e non il timer interno BPQ. I comandi di connessione riservati sono oscurati.

Ogni partner con script dispone di Sincronizza ora, anche se il timer automatico è disabilitato. Le richieste sono autenticate, protette da CSRF, limitate ai partner configurati e serializzate per evitare conflitti nella sessione amministrativa BPQ; sono bloccate durante una sessione rilevata, con modem impegnato o per 30 secondi dopo una richiesta. La conferma iniziale indica una richiesta a BPQ, mentre l’esito viene aggiornato dai log. Le regole restano modificabili in BPQ. I riquadri Arrivati nella BBS e Attività forwarding sono stati rimossi dalla home.

Verifica: `node --test test.mjs forwarding.test.mjs`.

## Winlink via radio

In Winlink, **Sync Internet** conserva lo scambio CMS esistente. **Sync Radio** apre il selettore dei gateway ufficiali PUBLIC: ricerca per nominativo, locator o località, filtro banda e orario, ordinamento per distanza, nominativo o frequenza. L’elenco viene scaricato dal [CSV pubblico Winlink](https://cms.winlink.org:444/GatewayChannels.aspx), senza chiave API, con cache di 15 minuti e aggiornamento manuale. La distanza deriva dai locator e non è una previsione di propagazione; VOACAP non è richiesto.

I canali sono filtrati per il modem HF rilevato (VARA, Pactor o ARDOP). Le frequenze mostrate sono dial USB, calcolate dalla frequenza centrale pubblicata meno 1500 Hz. Prima dell’uso verificare questo offset nella configurazione del modem. Gli orari dichiarati sono UTC; il timestamp del report usa il fuso del browser. Un report recente non garantisce che il gateway sia raggiungibile o il canale libero.

Per abilitare il pulsante di connessione, il controllo CAT deve già funzionare tramite il comando BPQ RADIO. Aggiungere nel file locale console.config.json `"winlinkRadio": {"catControl": true}` e riavviare il pannello. In assenza di CAT abilitato l’elenco resta consultabile. La selezione non trasmette: **Connetti e sincronizza** avvia esplicitamente la chiamata. Sono accettati solo canali dell’elenco aggiornato, in orario e con report entro sei ore; le richieste sono autenticate e protette da CSRF.

Il profilo cmsPeer (RMS per impostazione predefinita) deve avere script Internet RMS oppure C porta CMS. Prima della chiamata viene salvato un backup di BPQMail.cfg in BPQMailChat/Backup-winlink-radio-*. Il pannello sostituisce temporaneamente lo script con ATTACH / RADIO / CONNECT, disabilita il timer del profilo e usa B2 compresso. Al termine, con gli stream BBS inattivi, ripristina i campi originali e riabilita il sync Internet. Modem e BBS impegnati bloccano l’avvio; non viene forzato il canale occupato.

Lo stato di recupero è nel file locale winlink-radio.session.json, escluso da Git. Dopo un riavvio il pannello riprende il ripristino; una modifica manuale concorrente del profilo sospende il ripristino automatico e richiede verifica tramite il pulsante dedicato. Lasciare il pannello in esecuzione durante lo scambio. Lo stato iniziale conferma la richiesta a BPQ; l’esito e i conteggi provengono dai log, senza presumere la consegna della posta.

Verifica: `node --test test.mjs forwarding.test.mjs winlink-radio.test.mjs`.

## Terminale Telnet

La sezione **Terminale** apre una sessione Telnet reale verso BPQ sullo stesso PC, usando TCPPORT rilevata in BPQ32.cfg. **Collega** esegue l’accesso automatico con l’utente sysop configurato; le credenziali di accesso non vengono incluse nel testo restituito al browser. Non richiede VARA o un modem specifico. Se manca TCPPORT, il pulsante di navigazione viene nascosto.

Il terminale usa fosfori giallo ambra, scanline leggere, bagliore e cursore lampeggiante (fermo quando il sistema richiede movimento ridotto). Invio invia il comando; ↑ e ↓ richiamano la cronologia della pagina. Il testo è selezionabile e copiabile. Pulisci svuota solo la schermata; Salva testo scarica quanto visualizzato; Disconnetti chiude il socket. Lo scorrimento automatico si sospende risalendo nel testo e riprende con Torna al fondo.

Ogni sessione web ha un proprio collegamento e buffer in memoria, senza condivisione del terminale fra accessi. Le API richiedono autenticazione e CSRF per i comandi. Il server si collega soltanto al Telnet BPQ locale: non accetta host o porte forniti dal browser. Logout e scadenza dell’accesso chiudono la sessione; il socket viene chiuso anche dopo 90 secondi senza consultazione del terminale oppure 15 minuti senza comandi. Nessun registro viene salvato automaticamente su disco.

È una console a righe per il nodo BPQ e le sue applicazioni: non emula applicazioni a schermo intero VT100. Il testo remoto viene visualizzato come testo, senza eseguire HTML o sequenze di controllo ANSI. Limiti: 1000 caratteri per comando, 200.000 caratteri di output in memoria e 100 comandi nella cronologia del browser.

Verifica: `node --test test.mjs forwarding.test.mjs winlink-radio.test.mjs terminal.test.mjs`.
