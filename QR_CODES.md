# One QR per prescription (v5)

- When the pharmacist approves, the backend makes a random id (22 letters and digits, about 128 bits,
  from Python's `secrets`). Nobody can guess another patient's link.
- The id is stored in **Supabase**, table `qr_links` (token, plan_id, review_id, url, created_at, revoked).
  Only the backend talks to Supabase, with the service-role key from `.env`; Row Level Security is on
  with no policies, so browsers cannot read or list QR ids. If Supabase cannot be reached, approval
  stops with a clear message and nothing is half-saved; the pharmacist can press Approve again.
- Without `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` the same table lives in a local SQLite file
  (`data/runtime/dawai.db`), so the app still runs offline. `run_api.py` prints which one is in use.
- The id is also the plan id used by the patient app, doses, voice and the caregiver invite.
- The QR (approval page and Sticker Studio) encodes `http://<this laptop's Wi-Fi address>:5174/?plan=<id>`,
  which opens the standalone patient app (dawai-patient). Set `PATIENT_APP_URL` in `.env` to use
  another address (for example a deployed site).
- `/api/plans/<id>` answers only for ids in the database; a withdrawn QR (`revoked = 1`) gets 410.
- Plans approved before v5 keep working with their old links.

## Windows steps (phone and laptop on the same Wi-Fi or hotspot)
1. Close old `run_api.py` windows. Unzip `dawai-dost-icons-voice-v5.zip` to a new folder and copy your
   `.env` into its `dawai-dost` folder.
2. Supabase, once: create a project at supabase.com. In SQL Editor, run `backend/db/supabase_qr_links.sql`.
   In Project Settings > API copy the Project URL and the `service_role` secret into `.env`:
   `SUPABASE_URL=https://<project>.supabase.co` and `SUPABASE_SERVICE_ROLE_KEY=<secret>` (no quotes).
3. `python run_api.py`. Check the line `QR ids stored in: Supabase https://...`. It now listens on the network and prints `QR codes open: http://<ip>:5174/...`.
   If Windows Firewall asks, allow Python on **Private** networks.
4. New window: `cd dawai-patient`, `npm install`, `npm run dev` (port 5174). Allow Node.js in the firewall prompt.
5. New window: `cd pharmacist`, `npm install`, `npm run dev`, open http://localhost:5173.
6. Upload a prescription, verify, approve. Scan the QR with the phone: the patient app opens that plan. The new row shows in Supabase > Table Editor > qr_links.
7. If the phone cannot open it: the Wi-Fi must be set to Private (not Public) in Windows, and some
   office/college Wi-Fi blocks device-to-device traffic. A phone hotspot always works.
   Laptop only, no phone: `$env:HOST="127.0.0.1"` before `python run_api.py`.
