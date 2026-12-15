# Deploy Dawai Dost (v5) on Render + Supabase

One web service runs everything over HTTPS:
- `https://<name>.onrender.com/` pharmacist dashboard
- `https://<name>.onrender.com/patient/?plan=<id>` patient app (what the QR opens)
- `https://<name>.onrender.com/caregiver/` caregiver app

Keys live only in Render's Environment settings, never in the repository or the zip.

## Steps
1. **Supabase**: open your project > SQL Editor > paste `backend/db/supabase_qr_links.sql` > Run.
   Copy from Project Settings > API: the Project URL and the `service_role` secret.
2. **GitHub**: create a new **private** repository and upload this `dawai-dost` folder
   (GitHub Desktop: File > Add local repository > Publish, keep "private" ticked). `.gitignore`
   keeps `.env`, `node_modules` and the two photos with real patient details out.
3. **Render** (sign in with GitHub at render.com): New > Blueprint > choose the repository >
   it reads `render.yaml`. Fill in the secret values it asks for:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ELEVENLABS_API_KEY`, `GEMINI_API_KEY`. Apply.
4. Wait for the first build (about 5-10 minutes). Open the `onrender.com` link. The QR codes
   automatically point at `/patient/` on that address (Render tells the app its own URL).
5. Test: upload a prescription, verify, approve, scan the QR with any phone (mobile data is fine).

To redeploy after a change: push to GitHub; Render rebuilds by itself.

## What is kept, what is not (free Render plan)
- Kept (Supabase): every QR id and every approved plan. Stickers keep working after restarts and redeploys.
- Not kept: prescriptions still being reviewed, dose taps sent to the server, caregiver invite codes and
  cached voice audio live on the server's disk, which the free plan wipes on restart/redeploy.
  The patient app keeps its own taps on the phone. Approve a prescription in one sitting.
- The free plan sleeps after 15 minutes without visits; the next visit takes about a minute to wake.

Railway, Fly.io or any Docker host work too: same Dockerfile, same environment variables
(set `PATIENT_APP_URL=https://<your-address>/patient/` there, since only Render sets its URL automatically).
