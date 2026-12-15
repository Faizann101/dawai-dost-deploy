# Dawai Dost

**A pharmacist-verified prescription becomes a medicine plan with no text in it, for patients who cannot read.**

A pharmacist photographs a handwritten prescription. Three independent readers extract it, an agreement gate flags every field where they disagree (shown next to a crop of the photo), and the pharmacist resolves each flag, does a read-back and approves. Only then does the patient get a plan: colour and shape icons for each medicine, sun, noon and moon for timing, dots for days left, and a spoken voice in English or Hindi. The plan opens from a QR sticker, works offline on the phone, and a caregiver can follow along in a separate app.

Built for a hackathon. **Live demo:** https://dawai-dost-7ubw.onrender.com

| Page | Address |
| --- | --- |
| Pharmacist dashboard | [`/`](https://dawai-dost-7ubw.onrender.com/) |
| Patient app (what the QR opens) | [`/patient/`](https://dawai-dost-7ubw.onrender.com/patient/) |
| Caregiver app | [`/caregiver/`](https://dawai-dost-7ubw.onrender.com/caregiver/) |

The demo runs on Render's free plan: the first visit after 15 idle minutes takes about a minute to wake up.

---

## Contents

- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Features](#features)
- [Safety design](#safety-design)
- [Repository layout](#repository-layout)
- [Run it locally (Windows)](#run-it-locally-windows)
- [Run the tests](#run-the-tests)
- [Supabase setup](#supabase-setup)
- [Deploy to Render](#deploy-to-render)
- [Limitations](#limitations)
- [Further documentation](#further-documentation)

---

## How it works

1. **Photograph.** The pharmacist uploads a prescription photo in the pharmacist dashboard.
2. **Read three ways.**
   - **Gemini** reads the image three times (three separate runs count as one reader, and only when they agree).
   - A separate Gemini call **transcribes** the medicine lines as plain text and interprets nothing.
   - The transcript goes to two text readers: a **fine-tuned Adaption model** and a plain-code **rules parser**.
3. **Agreement gate.** Every field of every medicine gets a status: `agree` (all three readers equal, no flags), `flag` (any disagreement, a missing value, a reader flag, a rule failure) or `incomplete` (a reader was technically unavailable). Lines are green, red or incomplete.
4. **Pharmacist review.** Each flag is shown with every reader's value and a crop of the photo around that line. The pharmacist picks a reader's value or types the right one, acknowledges lines a reader marked for a pharmacist, and can strike out a medicine.
5. **Read-back and approve.** The pharmacist hears the plan read back from the approved values and approves. Approval refuses while anything is pending.
6. **QR sticker.** Approval creates a plan with a fresh random 22-character token. The token is stored in Supabase and printed as a QR code.
7. **Patient.** The patient scans the sticker. The phone gets only icons, timing, doses and days. It speaks each dose in a fixed template voice, records taps (also offline) and syncs them later.
8. **Caregiver.** The patient app shows an invite code (`DD-XXXXXX`) that a caregiver opens in the caregiver app for a read-only view of the plan and the taps.

## Architecture

```mermaid
flowchart LR
    subgraph Pharmacy["Pharmacist dashboard (React, /)"]
        UP[Upload photo]
        REV[Review flags<br/>with photo crops]
        APP[Read-back,<br/>teach-back, approve]
    end

    subgraph API["Flask backend (run_api.py)"]
        direction TB
        G1[Gemini run 1]
        G2[Gemini run 2]
        G3[Gemini run 3]
        TR[Gemini transcription<br/>text only]
        AD[Adaption fine-tune<br/>live or precomputed]
        RP[Rules parser]
        GATE{Agreement gate}
        RS[Review session<br/>approve refuses until<br/>nothing is pending]
        PLAN[Zero-text plan<br/>+ QR token]
        VOICE[Template voice<br/>en / hi]
        COMP[Dose taps and<br/>caregiver invites]
    end

    subgraph Ext["External services"]
        GEM[(Google Gemini)]
        EL[(ElevenLabs TTS)]
        SB[(Supabase<br/>qr_links, plans)]
    end

    PAT["Patient app (React PWA, /patient/)"]
    CARE["Caregiver app (React, /caregiver/)"]

    UP --> G1 & G2 & G3 & TR
    TR --> AD & RP
    G1 & G2 & G3 & AD & RP --> GATE
    GATE --> REV --> RS
    APP --> RS --> PLAN
    PLAN --> SB
    G1 & G2 & G3 & TR -.-> GEM
    VOICE -.-> EL
    PLAN -- "QR sticker ?plan=token" --> PAT
    PAT <--> VOICE
    PAT <--> COMP
    COMP -- "invite DD-XXXXXX" --> CARE
```

Everything runs as one Docker container: the Flask API serves the three built React apps at `/`, `/patient/` and `/caregiver/`, so they all call the API on the same address.

| Part | Technology |
| --- | --- |
| Backend | Python 3.12, Flask, Pydantic, `google-genai` |
| Pharmacist dashboard | React 18 + TypeScript, Vite (dev port 5173) |
| Patient app | React, Vite, installable PWA with a service worker (dev port 5174) |
| Caregiver app | React, Vite (dev port 5175) |
| Database | Supabase Postgres (tables `qr_links`, `plans`); falls back to a local SQLite file |
| Voice | ElevenLabs `eleven_multilingual_v2`, default premade voice "Sarah" |
| Hosting | Render, Docker, free plan (`render.yaml` Blueprint) |

## Features

**Pharmacist dashboard**
- Upload a prescription photo, or replay recorded demo runs with no API key (`?replay=N`).
- Every flagged field shows all reader values side by side with a crop of the photo (Gemini's bounding box, padded about 2%).
- Name warnings for the pharmacist only, for example a name that ran into the directions ("contains 'Sig'") or a tablet read as a capsule. They never change the name.
- Decide by picking a reader's value or typing one, acknowledge lines, strike out medicines.
- Read-back of the approved plan, a short teach-back game, and approval that produces the plan id and QR sticker.
- Voice preview of every sentence the patient will hear.

**Patient app** (no words on screen)
- Each medicine gets a colour-blind-safe colour and a shape (circle, square, triangle, diamond, hexagon, star, cross, heart).
- Four time slots: morning, afternoon, evening, night, shown as sun, noon and moon icons.
- Food icons (before, after, with food), one spoon per 5 ml for liquids, dots for doses and days left, and a separate "only when needed" section.
- Tap the tick to record a dose. Taps are kept on the phone, queued when offline and synced every 60 seconds or when the network returns.
- Voice says each dose in English or Hindi. Medicine names never reach the phone, so the voice says "Medicine 1", "Medicine 2".
- Built-in QR scanner, offline plan in localStorage, installable from the browser.
- Caregiver tab with an invite QR and a share button (WhatsApp/SMS).

**Caregiver app**
- Pairs with the patient's invite code, typed or opened as `?invite=DD-XXXXXX`.
- Read-only dashboard of the plan (with medicine names) and dose taps, refreshed every 30 seconds.

## Safety design

These rules are never relaxed:

1. **Nothing reaches the patient before pharmacist approval.** The plan id is created only by `approve()`, which refuses while any flagged or incomplete field, or any line a reader marked for a pharmacist, is still pending. Every patient and caregiver route needs an approved plan.
2. **The AI never invents or corrects a drug name.** The Gemini prompt is to transcribe exactly as written, never correct. The gate compares names after trimming and case-folding only. Name warnings are shown to the pharmacist and never change a value. Every reader's original value is kept in the audit trail.
3. **The patient hears only template speech.** Each sentence is filled from fixed English and Hindi templates (`backend/voice/templates.py`) using only approved values. No model writes, translates or rephrases anything the patient hears.

Other protections:
- **Green needs all three readers.** A field is `agree` only when every reader answered the same and passed the shared dosage rules. A missing reader makes it `incomplete`, never green.
- **No text on the patient's phone.** `GET /api/plans/<id>` returns no medicine names, source lines or reasons.
- **Unguessable QR links.** Each approval gets a fresh token from `secrets.token_urlsafe` (22 characters, about 128 bits), so links cannot be counted or guessed. A token can be revoked, after which the link answers 410.
- **The database is closed to browsers.** Both Supabase tables have Row Level Security on and no policies. Only the backend, using the service-role key, reads and writes them.
- **Server-side dose checks.** The backend rejects taps for a slot with no dose, a day outside the course, a medicine not in the plan, or an as-needed dose over its daily maximum.
- **Precomputed results are labelled.** If the Adaption model is not served live, its saved outputs are marked `source: "precomputed"` in the gate result.
- **No secrets in git.** Keys live in `.env` locally or in Render's Environment settings. `.gitignore` also keeps the two sample photos with real patient details (`test_images/1.png`, `test_images/6.png`) out of the repository.

## Repository layout

```
.
├── backend/
│   ├── api/            Flask app: routes (app.py), dose taps and invites (companion.py),
│   │                   QR registry (qr_registry.py), voice routes (voice_routes.py)
│   ├── gemini/         Gemini image reader (extractor.py) and its config
│   ├── transcript/     Separate Gemini text-only transcription
│   ├── adaption/       Adaption fine-tune reader; precomputed/ holds saved outputs
│   ├── rules_parser/   Plain-code reader on the transcript
│   ├── gate/           Agreement gate, pharmacist review session, name warnings
│   ├── voice/          ElevenLabs client (tts.py) and fixed speech templates
│   ├── visual/         Colour/shape looks and icon set
│   ├── schemas/        Frozen prescription schema v1.0
│   ├── db/             supabase_qr_links.sql (tables qr_links and plans)
│   ├── shared_contract.py  Dosage rules shared by every reader
│   └── pipeline.py     Runs the readers in parallel and calls the gate
├── pharmacist/         Pharmacist dashboard (React + TypeScript, Vite)
├── dawai-patient/      Patient app (React PWA, Vite)
├── caregiver-app/      Caregiver app (React, Vite)
├── tests/              pytest suite and recorded transcript fixtures
├── live_outputs/       Recorded Gemini runs used for replay demos
├── test_images/        Demo prescription images
├── tools/              Dataset, benchmark and deployment helpers
├── docs/               Design notes (readers and gate, extraction contract, Adaption runbook)
├── run_api.py          Start the backend (port 5000)
├── run_pipeline.py     Live run of the readers on one image
├── run_gate_replay.py  Gate on recorded runs, no API calls
├── run_voice_check.py  Diagnose voice/ElevenLabs problems
├── Dockerfile          One container: API + three built apps
├── render.yaml         Render Blueprint
└── .env.example        Backend settings (names only)
```

## Run it locally (Windows)

You need **Python 3.12**, **Node.js 22** and **Git**.

### 1. Get the code and install the backend

```powershell
git clone https://github.com/Faizann101/dawai-dost-deploy.git
cd dawai-dost-deploy
git checkout v5
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt pytest
```

### 2. Create `.env` next to `run_api.py`

```powershell
copy .env.example .env
notepad .env
```

Fill in the values you have. Everything is optional for a first look: with no keys you can still replay the recorded demo runs.

| Variable | What it is for |
| --- | --- |
| `GEMINI_API_KEY` | Gemini image reader and transcription |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `GEMINI_THINKING_LEVEL`, `GEMINI_TIMEOUT_SECONDS` | Gemini tuning (defaults in `.env.example`) |
| `ADAPTION_MODE` | `auto` (live if configured, else precomputed), `live`, `precomputed` or `off` |
| `ADAPTION_API_BASE`, `ADAPTION_API_KEY`, `ADAPTION_MODEL`, `ADAPTION_TIMEOUT_SECONDS` | Live Adaption endpoint |
| `ELEVENLABS_API_KEY` | Patient voice |
| `ELEVENLABS_MODEL` | Default `eleven_multilingual_v2` |
| `ELEVENLABS_VOICE_EN`, `ELEVENLABS_VOICE_HI` | Optional. Leave unset for the free-plan voice "Sarah"; library voices need a paid plan |
| `DAWAI_TTS_STUB` | `1` plays a short tone instead of speech (no key needed) |
| `DAWAI_LANGUAGES` | Languages offered, default `en,hi` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | QR and plan storage. Without them a local SQLite file is used |
| `PATIENT_APP_URL` | Optional. Where the QR sends phones (default: this computer's Wi-Fi address, port 5174) |
| `HOST`, `PORT` | Backend address, default `0.0.0.0:5000` |

The service-role key belongs in the backend `.env` only, never in a frontend `.env`. Never commit `.env`.

### 3. Start the backend

```powershell
python run_api.py
```

It prints the voice status, where QR ids are stored and the address the QR codes open. To keep it on this laptop only:

```powershell
$env:HOST="127.0.0.1"; python run_api.py
```

Quick check with no API keys (in a second window):

```powershell
curl.exe -X POST "http://localhost:5000/api/prescriptions?replay=6&without_adaption=1"
```

### 4. Start the three apps (one window each)

```powershell
cd pharmacist;     npm install; npm run dev    # http://localhost:5173
cd dawai-patient;  npm install; npm run dev    # http://<laptop-ip>:5174
cd caregiver-app;  npm install; npm run dev    # http://<laptop-ip>:5175
```

In dev mode each app calls the backend on the same host at port 5000. To point an app elsewhere, copy its `.env.example` to `.env.local` and set `VITE_API_BASE` (pharmacist and patient) or `VITE_API_BASE_URL` (caregiver). The patient app also takes `VITE_CAREGIVER_APP_URL`. Add `?mock=1` to any app URL (or set `VITE_MOCK=1`) for built-in sample data with no backend.

To scan a QR with a real phone, keep the phone and laptop on the same Wi-Fi. If Windows asks, allow Python through the firewall.

**Port already in use?** `run_api.py` refuses to start if another server answers on port 5000 and prints its process id. Close it with `taskkill /PID <pid> /F`, or find it with `netstat -ano | findstr :5000`.

## Run the tests

```powershell
python -m pytest -q
```

The suite runs offline with mocked model responses: 372 tests pass on the `v5` branch. Other checks:

```powershell
python run_gate_replay.py 6                      # gate on recorded data, no API calls
python run_gate_replay.py 6 --json               # the same, as JSON for the frontend
python run_pipeline.py test_images/3.png         # live run (needs GEMINI_API_KEY)
python run_voice_check.py                        # diagnose ElevenLabs problems
```

## Supabase setup

1. Create a Supabase project.
2. Open **SQL Editor > New query**, paste `backend/db/supabase_qr_links.sql` and **Run**. It creates:
   - `qr_links`: one row per QR (`token`, `plan_id`, `review_id`, `url`, `created_at`, `revoked`).
   - `plans`: each approved plan, so stickers keep working after restarts. `plan` is the zero-text patient view; `approved` is the pharmacist record with medicine names.
   Row Level Security is on for both, with no policies, so browsers cannot read them.
3. From **Project Settings > API**, copy the Project URL and the `service_role` secret into `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (backend only).

To withdraw a QR, set `revoked = true` on its row in `qr_links`; the patient link then answers 410.

## Deploy to Render

The repository includes `render.yaml`, a Blueprint for one free Docker web service. The Dockerfile builds the three apps with Node 22, then runs the Flask API on Python 3.12 on port 10000. Health check: `/api/voice/status`.

1. Set up Supabase as above.
2. Sign in to [render.com](https://render.com) with GitHub, then **New > Blueprint** and pick this repository.
3. Fill in the secret values it asks for: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ELEVENLABS_API_KEY`, `GEMINI_API_KEY`. `DAWAI_LANGUAGES` is set to `en,hi` by the Blueprint.
4. Apply and wait for the first build (about 5 to 10 minutes). QR codes point at `/patient/` on the Render address automatically.
5. Test: upload a prescription, verify, approve, scan the QR with any phone.

Pushing to the deployed branch redeploys. Any other Docker host works with the same Dockerfile and variables; set `PATIENT_APP_URL=https://<your-address>/patient/` there, since only Render provides its own URL automatically.

## Limitations

- **Free-plan resets lose some data.** Supabase keeps every QR id and approved plan. Prescriptions still in review, dose taps sent to the server, caregiver invite codes and cached voice audio live on the server's disk, which Render's free plan wipes on every restart or redeploy. The patient app keeps its own taps on the phone. Approve a prescription in one sitting.
- **Cold starts.** The free service sleeps after 15 minutes without visits and takes about a minute to wake.
- **Adaption may be precomputed.** When the fine-tuned model is not served live, the reader loads saved outputs from `backend/adaption/precomputed/`, made by running the real model offline for the demo prescriptions. These results are labelled `source: "precomputed"`. For other prescriptions the Adaption reader is unavailable and those fields are `incomplete`, never green.
- **Voice.** On the free ElevenLabs plan, library voices fail (`paid_plan_required`), so the default premade voice is used for both languages. The Hindi and English templates are drafts that still need native-speaker review.
- **Caregiver access.** There are no caregiver accounts: anyone holding an invite code can see the plan, including medicine names, and invite codes cannot yet be revoked or rotated.
- **Patient settings.** The language buttons and phone number field in the patient app's settings still show text.
- **Hackathon prototype.** Not a medical device and not tested with real patients at scale.

## Further documentation

- [`DEPLOY.md`](DEPLOY.md): deployment steps in detail
- [`CONNECTED_APPS.md`](CONNECTED_APPS.md): how the three apps talk to the backend
- [`VOICE_AND_ICONS.md`](VOICE_AND_ICONS.md): voice and icon design
- [`QR_CODES.md`](QR_CODES.md): QR tokens and storage
- [`docs/READERS_AND_GATE.md`](docs/READERS_AND_GATE.md): readers, gate rules and approval
- [`docs/SHARED_EXTRACTION_CONTRACT.md`](docs/SHARED_EXTRACTION_CONTRACT.md): the dosage rules every reader follows
- [`docs/ADAPTION_RUNBOOK.md`](docs/ADAPTION_RUNBOOK.md): Adaption dataset and benchmark
