# Update — auto restart fix

Masla: `.restart` (aur `.reboot`) `process.exit(0)` karta tha. Railway ka policy `ON_FAILURE` sirf crash (non-zero exit) par dobara chalata hai, exit 0 ko "kaam khatam" maanta hai, isliye bot band hi reh jata tha. Policy mein 10 retries ki hadd bhi thi.

Fix:
- `railway.json`: `restartPolicyType` = `ALWAYS` (retry limit nahi)
- `.restart`: sockets band karke exit code 1 se nikalta hai (kisi bhi host par dobara chalega)
- Sessions pehle jaisi hi wapas aati hain (boot par 3 second mein + har 90 second watchdog)

Railway par: redeploy karo. Agar Dashboard > Settings > Deploy mein "Restart Policy" alag dikhe to wahan bhi Always kar do.
