# Primo passo — assistente di studio

App personale per iPhone e iPad, **senza App Store e senza account sviluppatore Apple**.
È una **PWA** (web app installabile): la apri in Safari, «Aggiungi alla schermata Home»,
e da lì si comporta come un'app vera (icona, schermo intero, funziona anche offline).

## Come è fatta

| Pezzo | Cosa fa |
|---|---|
| **App** (React + Vite, cartella `src/`) | Tutte le schermate. Salva i dati **sul dispositivo** (IndexedDB), quindi funziona anche senza rete. |
| **Supabase** (gratis) | Database + file nel cloud: tiene **iPhone e iPad sincronizzati** e fa da backup. |
| **Claude** | Di default **tramite l'app Claude del tuo abbonamento**, senza costi extra: l'app prepara la richiesta, tu la incolli in Claude con il PDF e incolli qui la risposta. Facoltativo: modalità automatica a consumo con la Edge Function `supabase/functions/claude`. |
| **Hosting** (GitHub Pages, o Netlify/Vercel) | Serve l'app. A ogni modifica pubblicata, iPhone e iPad si aggiornano da soli alla riapertura: **niente build da reinstallare**. |

### Dati: in locale o su un DB?
Entrambi. Il dispositivo ha la sua copia (veloce, offline), Supabase tiene quella condivisa.
Senza Supabase l'app funziona lo stesso, ma iPhone e iPad avrebbero dati separati.

**Costi: zero.** Supabase e hosting sono gratuiti; Claude passa dal tuo abbonamento.

## Installazione (una volta sola)

### 1. Sul PC (Windows)
Serve [Node.js](https://nodejs.org) 22 o più recente e [Git](https://git-scm.com).

```bash
cd C:\Users\Laura\Desktop\py_env
git clone <url-della-tua-repo> assistente-studio
cd assistente-studio
npm install
npm run dev
```
Apri l'indirizzo mostrato (es. `http://localhost:5173`). Con `--host` lo vedi anche dall'iPhone sulla stessa Wi-Fi.

### 2. Supabase
1. Crea un progetto gratuito su [supabase.com](https://supabase.com).
2. **SQL Editor** → incolla ed esegui `supabase/migrations/0001_init.sql`, poi `supabase/migrations/0002_grants.sql`.
3. **Project Settings → API**: copia *Project URL* e *anon public key* in un file `.env.local` (vedi `.env.example`).
4. **Authentication → Providers → Email**: lascia attivo. Dopo aver creato il tuo account dall'app (Profilo → «Crea account»), in **Authentication → Settings** disattiva *Allow new users to sign up*: così l'app è solo tua.

### 3. Claude (facoltativo, a consumo)
Non serve: di default l'app usa l'app Claude del tuo abbonamento.
Solo se un giorno vuoi la modalità automatica (Profilo → Claude → Automatico), crea una chiave su [platform.claude.com](https://platform.claude.com) (è a consumo, separata dall'abbonamento claude.ai), poi:
```bash
npx supabase login
npx supabase link --project-ref <id-progetto>
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
npx supabase functions deploy claude
```

### 3b. Calendario (Google / iCloud)
Serve la Edge Function `calendar` (gratis). Una volta sola:
1. SQL Editor → esegui `supabase/migrations/0003_calendar.sql`.
2. Dal PC:
```bash
npx supabase login
npx supabase link --project-ref <id-progetto>
npx supabase functions deploy calendar --no-verify-jwt
```
(`--no-verify-jwt` perché Google Calendar scarica il calendario esami senza login; la lettura dei tuoi calendari controlla comunque il login dentro la funzione.)
3. Nell'app, Profilo → Calendario: incolla l'«indirizzo segreto in formato iCal» di Google Calendar; per vedere gli esami in Google/iPhone, «Crea il link» e aggiungilo come calendario sottoscritto.

### 4. Pubblicare e installare su iPhone/iPad
**GitHub Pages** (già pronto in `.github/workflows/deploy.yml`):
1. Repo su GitHub → *Settings → Pages → Source: GitHub Actions*.
2. *Settings → Secrets and variables → Actions*: aggiungi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. Fai `git push`: dopo un minuto l'app è su `https://<utente>.github.io/<repo>/`.

> GitHub Pages gratis richiede una repo pubblica (il codice si vede, i tuoi dati no: sono su Supabase protetti dal login).
> Se vuoi la repo privata usa **Netlify** o **Vercel** (gratis): collega la repo, comando `npm run build`, cartella `dist`, stesse due variabili d'ambiente.

Poi su iPhone e iPad: apri il link in **Safari** → Condividi → **Aggiungi alla schermata Home**. Apri l'app → icona profilo in alto → Accedi.

## Come si usa Claude senza pagare extra
- **Dividi con Claude** (Studio): 1) «Copia la richiesta» 2) «Manda il file a Claude»: si apre il foglio di condivisione di iOS, scegli Claude e incolla la richiesta 3) copia la risposta e incollala nell'app → «Leggi la lista». Funziona anche con immagini e appunti scritti a mano, perché Claude li legge interi.
- **Dammi il primo passo** (Sblocco): l'app lo calcola da sola, all'istante, a partire dall'argomento scelto. Se vuoi, «Chiedi a Claude» copia la richiesta e apre Claude.
- Consiglio: in claude.ai crea un **Progetto** «Studio» con le tue istruzioni (ADHD, metodi attivi, corsi) e incolla le richieste lì.

## Cosa c'è (rispetto alla specifica)

✅ fatto in questa versione
- **Profilo** (1): dati fissi, impegni fissi, giorni con il tuo ragazzo, feste, mezza giornata libera, corsi e date d'esame (scritto/orale/progetto).
- **Mattina** (2): primo passo + «Inizio: solo 5 minuti», checklist prima del telefono, conto alla rovescia, prossimo in lista, ultima prova, **check-in energia** (con «scarica» la giornata si alleggerisce).
- **Studio** (3): area per corso, upload PDF/immagini (sincronizzati), «Dividi con Claude», teoria/esercizi, conto ore/giorni/minuti al giorno (con margine 25% e giorni a studio ridotto), **livello di sicurezza per argomento**, **correzione automatica delle stime** dai round («di solito ci metti il 30% in più»).
- **Round** (6): 5/25/45/Flusso, campanella con controllo iperfocus, pausa in colori di riposo, round salvati per argomento, **body doubling**, il timer sopravvive alla chiusura dell'app.
- **Sblocco** (7): i tre blocchi, micro-passo da Claude, **scelta dalla lista Studio**.
- **Sera** (9): lilla e celeste, primo passo per domani, registro delle prove, checklist per spegnere, si apre da sola dopo le 20.
- **Benessere** (10): segnale di sovraccarico dopo 3 check-in «scarica» di fila.
- **Dati** (13): tutti quelli elencati, più backup esporta/importa e lista dei desideri.

🔜 prossimi passi naturali
- Pianificazione (4): piano a ritroso, piano della settimana, piano del giorno, ricalcolo.
- Dopo la lezione (5): trascrizione + appunti → cosa manca, promemoria 48 ore.
- Ripasso attivo (8): scrittura a memoria guidata, quiz, simulazione d'orale e di scritto.
- Riepilogo della settimana (10).
- Notifiche (11): le web app installate su iOS 16.4+ possono ricevere notifiche push; in alternativa il bot Telegram. Entrambe si fanno con una Edge Function + cron su Supabase.

## Comandi utili
```bash
npm run dev        # sviluppo
npm run build      # controlla i tipi e crea dist/
npm run preview    # prova la build
```
