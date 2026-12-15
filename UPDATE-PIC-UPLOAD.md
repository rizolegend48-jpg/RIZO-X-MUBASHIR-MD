# Update — pairing site "Upload bot pic" (bot par)

Naya: `lib/pic-upload.js` (main.js mein judta hai)
- `POST /api/pic` — Firebase login token (Authorization: Bearer) Google ki public keys se verify, JPEG max 700 KB, MongoDB (`botpics`) mein save, har user ki akhri 5 pics, 20 uploads/ghanta
- `GET /api/pic?id=...` — image (cache 1 saal); `GET /api/pic?ping=1` — jaanch: {"ok":true,"via":"bot","mongo":true}
- Koi nayi env zaroori nahi. Optional: `FIREBASE_PROJECT_ID` (default rizo-md), `PUBLIC_URL` (Railway par `RAILWAY_PUBLIC_DOMAIN` se khud banta hai)
- Site (`js/ownbot.js`) pehle `servers.json` wale bot URL par upload karti hai, na mile to site ke `/api/pic` par.
Zaroori: MONGODB_URI chal raha ho.
