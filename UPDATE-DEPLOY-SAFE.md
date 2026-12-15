# Update — redeploy par sessions unlink na hon

## Masla
GitHub se redeploy par Railway naya container chalu karta hai jabke purana abhi chal raha hota hai. Dono ek hi session (creds) se WhatsApp se jud jayein to WhatsApp 440/401 deta hai, aur purana code 401 milte hi session MongoDB se udaa deta tha (unlink).

## Fix
1. `lib/instance-lock.js`: MongoDB mein lease (`bot_lock`). Naya instance tab tak sessions start nahi karta jab tak purana instance band hokar lease na chhod de.
   - Deploy par purana SIGTERM milte hi sockets band karke lease chhodta hai, naya ~2 second mein sessions utha leta hai.
   - Crash par lease 30 second mein khud expire.
   - MongoDB na ho / na chale to 20s baad bina lock ke chal padta hai (pehle jaisa).
2. 401 par session foran delete nahi hoti: 3 baar lagatar 401 (20s aur 60s ke baad dobara try) aaye tabhi logout maana jata hai. Asli logout par bhi ~80 second mein hat jati hai. Panel se "remove" ya khud ka logout foran hota hai.
3. `railway.json`: `drainingSeconds: 20` (purane instance ko band hone ka waqt), restart policy ALWAYS.
4. `.restart` bhi lease chhodta hai, to restart foran sessions wapas laata hai.

## Railway par (bohat zaroori, ek baar)
Signal keys sirf container ki disk par hoti hain (MongoDB mein sirf creds). Disk har deploy par saaf ho jati hai. Isliye:
1. Service > Volumes > New Volume, mount path: `/data`
2. Variables mein: `SESSION_DIR=/data/session`
3. Redeploy

Volume lagne par Railway purana aur naya container ek saath nahi chalata (volume ek hi jagah mount ho sakta hai) aur keys bhi bachi rehti hain.
`MONGODB_URI` zaroor set rakho.

Pehli baar volume lagane ke baad sessions MongoDB (creds) se wapas aa jayengi.
