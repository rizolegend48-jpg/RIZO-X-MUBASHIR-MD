# Update — Panel "Users" tab (WhatsApp users)

Naya: `lib/panel-users.js` (data `data/panel-users.json` mein save hota hai)

## Kya jura
- `lib/panel-api.js`: routes `GET /api/panel/users`, `POST /api/panel/user`, `POST /api/panel/broadcast` (x-panel-token se protected)
- `main.js`:
  - adapter wiring (sessions list, disconnect, remove, sendText)
  - banned session/number ke messages ignore
  - per-user `PREFIX` aur `WORK_TYPE` override (panel > Users > Settings)
  - watchdog banned session ko dobara connect nahi karta

## Actions (panel se)
ban / unban / disconnect / remove / settings / message / broadcast
- disconnect: socket band, session rehti hai (banned na ho to watchdog ~90s mein wapas jod deta hai)
- remove: logout + session files + MongoDB se hamesha ke liye hatao
- broadcast: har session ke apne number se dheere dheere (2.5-4.5s gap) bheja jata hai

Railway par sirf redeploy karo. Site wali zip (RIZO_MINI_VERCEL) mein kuch badalna nahi.
