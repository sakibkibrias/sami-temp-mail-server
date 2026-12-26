// SAMi Temp Mail send proxy.
// Keeps the Brevo API key server-side (env BREVO_API_KEY) so it is never
// embedded in the Android APK. No dependencies, Node >= 18 (global fetch).
const http = require('http');

const PORT = process.env.PORT || 3000;
const SENDER = { name: 'SAMi Temp Mail', email: 'sakibkibria22@gmail.com' };
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const MAX_PER_HOUR = 20;
const hits = new Map(); // ip -> [timestamps]

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 3600_000);
  if (arr.length >= MAX_PER_HOUR) { hits.set(ip, arr); return true; }
  arr.push(now);
  hits.set(ip, arr);
  return false;
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method === 'GET' && req.url === '/')
    return send(res, 200, { ok: true, service: 'sami-temp-mail-server' });
  if (!(req.method === 'POST' && req.url === '/api/send'))
    return send(res, 404, { ok: false, error: 'Not found' });

  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '')
    .toString().split(',')[0].trim();
  if (rateLimited(ip))
    return send(res, 429, { ok: false, error: 'Too many emails. Try again later.' });

  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 100_000) req.destroy(); });
  req.on('end', async () => {
    let d;
    try { d = JSON.parse(raw || '{}'); }
    catch { return send(res, 400, { ok: false, error: 'Invalid JSON' }); }

    const to = String(d.to || '').trim();
    const subject = String(d.subject || '').trim().slice(0, 200) || '(no subject)';
    const body = String(d.body || '').trim();
    const replyTo = String(d.replyTo || '').trim();

    if (!EMAIL_RE.test(to))
      return send(res, 400, { ok: false, error: 'Enter a valid email address in the To field.' });
    if (!body)
      return send(res, 400, { ok: false, error: 'Write something in the email body first.' });
    if (body.length > 20000)
      return send(res, 400, { ok: false, error: 'Email body is too long.' });

    const key = process.env.BREVO_API_KEY;
    if (!key)
      return send(res, 500, { ok: false, error: 'Mail server is not configured yet (missing BREVO_API_KEY).' });

    const payload = {
      sender: SENDER,
      to: [{ email: to }],
      subject,
      textContent: body,
    };
    if (EMAIL_RE.test(replyTo)) payload.replyTo = { email: replyTo };

    try {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': key,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const text = await r.text();
      let j = {};
      try { j = JSON.parse(text); } catch {}
      if (r.ok) return send(res, 200, { ok: true, messageId: j.messageId || null });
      const msg = j.message || ('Brevo error HTTP ' + r.status);
      return send(res, r.status === 401 ? 502 : 400,
        { ok: false, error: 'Could not send: ' + msg });
    } catch (e) {
      return send(res, 502, { ok: false, error: 'Could not reach the mail service. Try again.' });
    }
  });
});

server.listen(PORT, () => console.log('sami-temp-mail-server on ' + PORT));
