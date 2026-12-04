# ChatMap for Twitch VODs

**ChatMap for Twitch VODs** è uno userscript che disegna una **heatmap dell'attività della chat** sotto la barra di avanzamento dei VOD di Twitch, per trovare subito i momenti chiave. Conta i messaggi per minuto, salva i progressi in locale e, se vuoi, esporta la chat in un file TXT.

Utile a streamer, staff e moderatori, e a chi vuole analizzare la chat di un VOD o ritrovare i propri messaggi.

## Funzioni

- Heatmap dei messaggi per minuto sotto la seek bar, con tooltip al passaggio del mouse.
- Caricamento dell'intero VOD o solo di un **intervallo** (`HH:MM:SS`, `MM:SS` o secondi). Gli intervalli caricati in seguito si sommano a quelli già salvati.
- **Pausa e ripresa**: i progressi restano salvati e il caricamento riparte da dove si era fermato.
- **Salvataggi periodici** ogni qualche migliaio di messaggi, con una breve pausa per non sovraccaricare Twitch.
- **Ripresa più stabile**: al resume ogni intervallo non finito riparte pochi secondi prima del punto di arresto, con una richiesta nuova al posto del vecchio puntatore. I duplicati vengono ignorati.
- **Alternativa per tempo**: se Twitch rifiuta il puntatore di una pagina, l'intervallo continua secondo per secondo invece di bloccarsi.
- **Esportazione TXT** della chat (opzionale, disattivata di default).
- Pannello in stile terminale con interfaccia in inglese; la lingua del browser si può attivare dal pannello (italiano, spagnolo, francese, tedesco, portoghese).
- Azzeramento completo dei dati locali di un VOD con `[reset]`.

## Installazione

1. Installa un gestore di userscript, ad esempio [Tampermonkey](https://www.tampermonkey.net/) o Violentmonkey.
2. Installa lo script da [Greasy Fork](https://greasyfork.org/it/scripts/603809-twitch-vod-chatmap) oppure apri il file [`twitch-vod-chatmap.user.js`](https://raw.githubusercontent.com/bartopanzer/twitch-chat-heatmap/main/twitch-vod-chatmap.user.js) di questo repository e conferma l'installazione.
3. Apri un VOD su `twitch.tv/videos/...`: il pannello compare nella parte bassa della chat.

## Come si usa

| Comando | Cosa fa |
| --- | --- |
| `[load]` / `[resume]` | Avvia o riprende il caricamento |
| `[pause]` | Mette in pausa e salva |
| `[export]` | Scarica il file TXT della chat |
| `[reset]` | Cancella i dati locali del VOD (chiede conferma; non disponibile durante il caricamento) |
| `range` | Inizio e fine dell'intervallo. Fine vuota = fino alla fine del VOD |
| `export: yes / no` | Salva anche il testo della chat durante il caricamento |

Per esportare il testo, imposta `export: yes` **prima** di una scansione nuova: i messaggi già contati non si possono ricostruire dai soli ID.

## Privacy

- Le richieste vanno solo all'endpoint GraphQL di Twitch. Nessun server esterno, nessuna libreria remota.
- Gli header di sessione restano in memoria e non vengono scritti nel database locale, negli export o nel pannello info.
- Progressi e ID dei messaggi sono salvati in IndexedDB nel tuo browser. Se attivi l'esportazione, vengono salvati anche testi e nomi utente.
- Disattivare l'esportazione ferma la raccolta di nuovo testo ma non cancella quello già salvato; per quello usa `[reset]`.
- L'archivio del browser è legato al sito, non è un archivio cifrato.
- Lo sfondo animato del pannello è disegnato dallo script stesso, senza immagini o file da rete; si disattiva se il browser chiede meno animazioni.

## Limiti

- Twitch può rifiutare le richieste: il recupero completo non è garantito.
- Il 100% indica che gli intervalli sono stati percorsi secondo le risposte ricevute, non un controllo indipendente della chat o del testo esportato.
- Con l'alternativa per tempo, un secondo con più messaggi di quelli che entrano in una pagina può risultare parziale. In quel caso la sezione `info` mostra una nota accanto ai messaggi.
- L'esportazione può essere parziale se la scansione lo è.
- Non è un prodotto ufficiale e non è affiliato a Twitch.

## Segnalazioni

Apri una [issue su GitHub](https://github.com/bartopanzer/twitch-chat-heatmap/issues) o scrivi su Greasy Fork. Nel pannello, sotto `info`, il pulsante `copy` copia un riepilogo tecnico (versione, intervalli, ultimo errore) da allegare alla segnalazione. Non contiene header di sessione.

## Licenza

MIT.

## Changelog

### 0.21.0
- Ripresa più stabile: ripartenza con richiesta nuova pochi secondi prima del punto di arresto.
- Salvataggi periodici e breve pausa ogni qualche migliaio di messaggi.
- Alternativa per tempo quando Twitch rifiuta il puntatore di pagina: niente più intervalli bloccati.
- `[reset]` azzera subito contatori e heatmap e cancella i dati locali.
- Nuovo aspetto del pannello: titolo, bordi sui tasti, sfondo animato leggero, colori nella sezione info.
