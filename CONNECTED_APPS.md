# Patient and caregiver apps on the live backend

Three apps, one backend. Each frontend is its own Vite project with its own API address and can be built and deployed alone.

| App | Folder | Dev port | Backend address setting |
| --- | --- | --- | --- |
| Pharmacist (unchanged) | `pharmacist/` | 5173 | `VITE_API_BASE` |
| Patient | `dawai-patient/` | 5174 | `VITE_API_BASE` (see `.env.example`) |
| Caregiver | `caregiver-app/` | 5175 | `VITE_API_BASE_URL` (see `.env.example`) |

If you don't set the address, dev mode uses the same host on port 5000. A production build calls the same origin it is served from. The backend already sends `Access-Control-Allow-Origin: *`, so the apps can live on different hosts.

## Run it

```
python run_api.py                                  # backend on :5000 (HOST=0.0.0.0 for phones)
cd dawai-patient  && npm install && npm run dev    # http://<laptop-ip>:5174
cd caregiver-app  && npm install && npm run dev    # http://<laptop-ip>:5175
```

## Flow

1. The pharmacist approves a prescription in the pharmacist app. Approval creates the plan id.
2. The patient app opens with `?plan=<id>` or `#/p/<id>`, or the patient scans the sticker QR with the in-app camera scanner. It reads `GET /api/plans/<id>`, which carries no text and no names.
3. A tap on the tick records the dose on the phone straight away. It then goes up with `POST /api/plans/<id>/doses`. If the phone is offline, taps wait in a queue and sync when the network comes back (every 60 s, and whenever the phone comes back online).
4. The Caregiver tab in the patient app shows an invite QR and a share button (WhatsApp/SMS). The invite comes from `POST /api/plans/<id>/caregiver-invite` and has the form `DD-XXXXXX`.
5. The caregiver app pairs with that code, typed in or opened as `?invite=DD-XXXXXX`. It reads `GET /api/caregiver/<code>`, which gives the plan with medicine names and the taps. It refreshes every 30 s and is read-only.

Use `?mock=1` (or `VITE_MOCK=1`) to bring back the old built-in sample data for UI work with no backend.

## Backend changes

- New file `backend/api/companion.py`. `backend/api/app.py` gained 3 lines that register it.
- Taps are stored in `data/runtime/doses/<plan_id>.json` and invites in `data/runtime/invites/`.
- The server rejects:
  - a tap for a time slot that has no dose,
  - a day outside the course,
  - a medicine that isn't in the plan,
  - an as-needed dose over its daily maximum.
- A repeat tap (same day, medicine and slot) is stored once.
- In an offline batch, bad taps come back under `rejected`. The rest are still saved.
- New tests are in `tests/test_companion.py`. The full suite passes: 337 tests.

## Patient app changes

- It reads the real plan: 4 time slots (an evening slot was added), and each medicine shows the pharmacist's colour and shape.
- Liquids show one spoon per 5 ml, in halves.
- There is a separate "only when needed" section, and a distinct "with food" icon. "Any time" shows no food icon.
- Text removed from the screen: progress digits, clock times, times a dose was taken, the patient ID chip, caregiver initial and phone digits, history numbers.
- Voice says "Medicine 1", "Medicine 2", because names never reach the phone.
- Offline:
  - the last plan and the taps are kept in localStorage;
  - a service worker caches the app shell in production builds;
  - a manifest makes it installable.

## Not done yet

- **Caregiver login.** The backend has no caregiver accounts; whoever has the invite code can see the plan. Medicine names are visible to anyone holding the code.
- **Language buttons in patient Settings.** English, हिन्दी and தமிழ் are still shown as words there.
- **Phone number field in patient Settings.** It still shows digits while typing.
- **Invite reset.** An invite code can't be revoked or rotated yet.
