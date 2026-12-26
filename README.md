# SAMi Temp Mail Server

Send proxy for the SAMi Temp Mail Android app. The app POSTs to
`POST /api/send` with `{to, subject, body, replyTo}`; this server sends via
Brevo (`https://api.brevo.com/v3/smtp/email`) from the verified sender
"SAMi Temp Mail <sakibkibria22@gmail.com>", with Reply-To set to the user's
temp address so replies land in the temp inbox.

The Brevo API key lives ONLY in the `BREVO_API_KEY` environment variable on
the server. It is never in this repo and never in the APK.

Rate limit: 20 emails/hour per IP. `GET /` is a health check.

## Deploy on Render (free)

1. Render dashboard -> New -> Web Service.
2. Connect this GitHub repo (`sakibkibrias/sami-temp-mail-server`).
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`.
4. Instance type: Free.
5. Environment -> Add environment variable:
   - Key: `BREVO_API_KEY`
   - Value: your Brevo API key (paste it there yourself, never commit it).
6. Create Web Service. The service URL will be
   `https://sami-temp-mail-server.onrender.com` (if the name is taken, Render
   adds a suffix - then the app URL must be updated to match).

Note: Render free services sleep after ~15 minutes idle; the first send
after sleep can take about a minute while it wakes. The app shows
"Connecting to mail server..." and retries once.
