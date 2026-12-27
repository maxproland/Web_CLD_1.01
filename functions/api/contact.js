/*
  Maxpro Land: contact form backend (Cloudflare Pages Function, route: POST /api/contact)

  Flow: the contact page posts JSON here, this function validates it and sends an email
  through Gmail SMTP. Nothing is stored.

  Environment variables (Cloudflare Pages > Settings > Variables and Secrets):
    GMAIL_USER          Gmail address that sends and, by default, receives the messages
    GMAIL_APP_PASSWORD  Gmail app password (store as a Secret)
    CONTACT_TO          optional: receive messages at a different address
    SMTP_HOST, SMTP_PORT, SMTP_SECURE   optional overrides (defaults: smtp.gmail.com, 465, on)
*/
import { connect } from 'cloudflare:sockets';

const EMAIL_PATTERN = /^[^\s<>@"]+@[^\s<>@"]+\.[^\s<>@"]+$/;
const MIN_FILL_TIME_MS = 2000; /* a human needs more than 2 seconds to fill the form */

/* ---------- Small helpers ---------- */

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** One-line text, trimmed and limited in length (prevents header injection). */
function oneLine(value, maxLength) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLength);
}

/* ---------- Minimal SMTP client (implicit TLS, AUTH LOGIN) ---------- */

async function sendMail({ host, port, secure, user, pass, from, to, replyTo, subject, text }) {
  for (const address of [from, to, replyTo]) {
    if (!EMAIL_PATTERN.test(address || '')) throw new Error('Invalid address');
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const base64 = (value) => {
    let binary = '';
    for (const byte of encoder.encode(value)) binary += String.fromCharCode(byte);
    return btoa(binary);
  };

  const socket = connect({ hostname: host, port }, { secureTransport: secure, allowHalfOpen: false });
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  let buffer = '';

  /* Read one complete SMTP reply (it may span several "250-" lines). */
  async function readReply() {
    for (;;) {
      const match = buffer.match(/^(?:\d{3}-[^\n]*\n)*\d{3} [^\n]*\n/);
      if (match) {
        buffer = buffer.slice(match[0].length);
        return match[0];
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('SMTP connection closed');
      buffer += decoder.decode(value, { stream: true });
    }
  }

  async function expect(code) {
    const reply = await readReply();
    if (!reply.startsWith(code)) throw new Error('SMTP ' + reply.slice(0, 3) + ' (expected ' + code + ')');
  }

  async function command(line, code) {
    await writer.write(encoder.encode(line + '\r\n'));
    await expect(code);
  }

  try {
    await expect('220');
    await command('EHLO maxproland.pages.dev', '250');
    await command('AUTH LOGIN', '334');
    await command(base64(user), '334');
    await command(base64(pass), '235');
    await command(`MAIL FROM:<${from}>`, '250');
    await command(`RCPT TO:<${to}>`, '250');
    await command('DATA', '354');

    const body = base64(text).replace(/(.{76})/g, '$1\r\n');
    const message = [
      `From: Maxpro Land <${from}>`,
      `To: <${to}>`,
      `Reply-To: <${replyTo}>`,
      `Subject: =?UTF-8?B?${base64(subject)}?=`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@maxproland>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      body,
    ].join('\r\n');
    await command(message + '\r\n.', '250');

    try { await command('QUIT', '221'); } catch (error) { /* the mail is already sent */ }
  } finally {
    try { await socket.close(); } catch (error) { /* ignore */ }
  }
}

/* ---------- Request handler ---------- */

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);

  /* Accept posts from this website only. */
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return json({ ok: false, error: 'Request not allowed.' }, 403);
  }

  if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) {
    return json({ ok: false, error: 'The contact form is not available yet. Please try again later.' }, 503);
  }

  let data;
  try { data = await request.json(); } catch (error) { return json({ ok: false, error: 'Invalid request.' }, 400); }

  /* Spam traps: a filled hidden field, or a form submitted too fast. */
  if (data.website) return json({ ok: true }); /* pretend success, drop the message */
  if (!(Number(data.t) >= MIN_FILL_TIME_MS)) return json({ ok: false, error: 'Please wait a moment and try again.' }, 400);

  const name = oneLine(data.name, 100);
  const email = oneLine(data.email, 200);
  const subject = oneLine(data.subject, 150);
  const message = String(data.message ?? '').trim().slice(0, 4000);

  if (!name || !EMAIL_PATTERN.test(email)) return json({ ok: false, error: 'Please enter your name and a valid email address.' }, 400);
  if (message.length < 10) return json({ ok: false, error: 'Please write a message of at least 10 characters.' }, 400);
  if (data.consent !== true) return json({ ok: false, error: 'Please accept the privacy notice to continue.' }, 400);

  /* Turnstile bot check: the token is verified by Cloudflare and works only once. */
  if (!env.TURNSTILE_SECRET_KEY) {
    return json({ ok: false, error: 'The contact form is not available yet. Please try again later.' }, 503);
  }
  const token = String(data['cf-turnstile-response'] ?? '');
  let human = false;
  if (token && token.length <= 2048) {
    try {
      const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: token,
          remoteip: request.headers.get('cf-connecting-ip') || '',
        }),
      });
      human = (await check.json()).success === true;
    } catch (error) {
      console.error('turnstile check failed:', error && error.message);
    }
  }
  if (!human) return json({ ok: false, error: 'Verification failed. Please complete the check and try again.' }, 403);

  try {
    await sendMail({
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SMTP_PORT) || 465,
      secure: env.SMTP_SECURE || 'on',
      user: env.GMAIL_USER,
      pass: env.GMAIL_APP_PASSWORD,
      from: env.GMAIL_USER,
      to: env.CONTACT_TO || env.GMAIL_USER,
      replyTo: email,
      subject: '[Maxpro Land] ' + (subject || 'New message'),
      text: `Name: ${name}\nEmail: ${email}\n\n${message}\n`,
    });
    return json({ ok: true });
  } catch (error) {
    console.error('contact send failed:', error && error.message);
    return json({ ok: false, error: 'Sorry, your message could not be sent. Please try again later.' }, 502);
  }
}
