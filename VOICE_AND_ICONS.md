# Shared icons and ElevenLabs voice

Builds on CONNECTED_APPS.md. Synthetic data only.

## One icon set for every app
- Source: `backend/visual/icon_set.json`, exported from the patient app's own icon
  components (`cd dawai-patient && npm run export-icons`). Medicine colours and shapes:
  `backend/visual/looks.json`.
- On approval the backend copies the icons used by that plan into the approved record
  (`visual`, and `looks[n].token_svg`). The patient plan and caregiver view carry the same
  copy, so a later change to the icon set never changes an approved plan.
- Pharmacist (approval cards, `#/p/<plan>`, sticker studio), patient app and caregiver app
  all draw those stored SVGs. `GET /api/visual` serves the set for screens without a plan.
- If you redraw an icon: edit it in dawai-patient, run `npm run export-icons`, restart the API.

## Voice
- Speech text is built only from pharmacist-approved values with fixed templates
  (`backend/voice/templates.py`), in English and Hindi (Tamil was dropped on 2026-12-15). The medicine name is read as approved,
  never translated or corrected. Templates are marked draft until a native speaker reviews them.
- The backend calls ElevenLabs (`/v1/text-to-speech/{voice}`, model `eleven_multilingual_v2`).
  The key lives only in the backend `.env` (see `backend/voice/.env.example`); responses never contain it.
- Audio is stored under `data/runtime/audio/`, named by a hash of text + language + voice +
  model + speed. Changed instructions give new text, so new audio is made; approval pre-generates
  the plan language in the background.
- Endpoints: `GET /api/voice/status`, `GET /api/prescriptions/<rid>/voice[/<line>]?lang=&slow=`
  (pharmacist preview, 409 until that line is reviewed), `GET /api/plans/<pid>/voice[/<n>]?lang=&slow=`
  (patient, no text returned). No key: 503 and the apps fall back to the phone's own voice.
- Pharmacist: "▶ Patient voice" on each approval card, and Language & voice page with all three
  languages, pause and resume. Patient app and `#/p` page: play, pause, replay, slow; audio is
  cached offline by the service worker.

## Windows setup, step by step (PowerShell)
1. Close every window that runs `run_api.py` (Ctrl+C). If unsure: `netstat -ano | findstr :5000`, then
   `taskkill /PID <number> /F` for each line.
2. Unzip the newest `dawai-dost-icons-voice.zip` to a NEW folder (do not unzip over the old one).
3. Copy your `.env` into the new `dawai-dost` folder (next to `run_api.py`). In it keep
   `ELEVENLABS_API_KEY=...` (no quotes, no spaces). Delete any `ELEVENLABS_VOICE_HI` / `ELEVENLABS_VOICE_TA` line.
   `ELEVENLABS_VOICE_EN` may stay only if it is a default (premade) voice or your own voice.
4. Open a NEW PowerShell window (old windows may still hold old `$env:` values), then:
   `cd <new folder>\dawai-dost` and `pip install -r requirements.txt`
5. `python run_voice_check.py` — every line must say [OK]. It prints the setup (never the key), makes one
   short clip per language (about 30 characters of credit) and says exactly what to fix.
6. `python run_api.py` — the first line must say `icons-voice v4`. If it says another API is already on
   port 5000, close that one (step 1).
7. Second window: `cd pharmacist`, `npm install`, `npm run dev`, open http://localhost:5173
8. Upload the prescription again (the server forgets open prescriptions when it restarts), verify,
   then press "Patient voice". The run_api window should show `GET /api/prescriptions/.../voice/...  200`.

Voices: unset means the default premade voice "Sarah" (`EXAVITQu4vr4xnSDxMaL`), which free plans may use.
**Free ElevenLabs accounts can only use default (premade) or their own voices through the API**; library
voices give `402 paid_plan_required`. On a paid plan: Maya `stK1hKAoX4FWUXUO9LMP` (Indian English),
Rimi `BSRir8EZIt8dw8tYkSra` (Hindi). A restricted API key needs the Text to Speech permission.
Plan languages: English and Hindi (`DAWAI_LANGUAGES=en,hi`).

## When voice fails
- `python run_voice_check.py` first. It also catches: an old build or another folder answering on
  port 5000, `$env:` values in PowerShell that override `.env`, the stub tone switched on, and TLS/proxy errors.
- If the browser was open on a prescription before the server restarted, the pharmacist app now shows a
  red banner (it used to fall back silently to the demo prescription, whose voice is the browser's).
- The terminal running run_api.py prints `[voice] ElevenLabs failed ...` with ElevenLabs' own error
  and a `[voice] Fix:` line. The key is never printed.
- The pharmacist button says why the browser voice played: no key, voice needs a paid plan, voice not
  found, credits used up, key rejected, or ElevenLabs unreachable. The Language & voice page shows the fix.

## Medicine names
- The voice reads the approved name exactly as written, so the pharmacist now sees a warning when a
  name looks like it holds part of the directions ("... tablet Sig", "Acyclovir 400 1") or when the
  form and dose unit disagree (tablet read as capsule). Nothing is changed automatically.
- Cause found: on Verification, the edit box was pre-filled with the rules parser's value even when
  readers disagreed, so Confirm accepted it. It now starts empty unless two readers agree.
- The rules parser now ends a name at "Sig:" (the start of printed directions).
- Plans approved before this fix keep their names. Re-run those prescriptions to correct them.

## Tested (2026-12-15)
- pytest: 366 passed, including voice, icon, error and name-check tests (fake ElevenLabs client).
- Headless Chrome, stub audio: approved a plan; approval cards, `#/p` page, patient app and
  caregiver app showed only icons from the backend set (9 identical across all three);
  pharmacist preview, `#/p` play and patient-app play each fetched backend audio (200/206).
- Not tested: real ElevenLabs calls (no key here, and this sandbox cannot reach api.elevenlabs.io).

## Known gaps
- Hindi wording needs native-speaker review before real patients.
- Re-tested 2026-12-15 against a fake ElevenLabs answering 402: terminal log, button label and fix text all shown.
- iPhone Safari may need a fresh tap before audio plays.
- Pharmacist icons are blank if the API is unreachable.
