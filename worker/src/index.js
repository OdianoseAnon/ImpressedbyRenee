/**
 * Impressed by Renee — booking relay
 * ---------------------------------------------------------------------------
 * A Cloudflare Worker that accepts the booking form's JSON POST and forwards
 * it as an email through Resend. The browser never sees a mail key, the
 * recipient is decided here (MAIL_TO, default test inbox ymmsw1@gmail.com),
 * and the site stays a plain static bundle.
 *
 * Environment (wrangler.toml [vars] or dashboard):
 *   MAIL_TO          comma-separated recipients. Default: ymmsw1@gmail.com
 *   MAIL_FROM        verified Resend sender. Default: onboarding@resend.dev
 *                    (Resend's sandbox sender, which only reaches the Resend
 *                    account owner's own address — perfect while testing).
 *   ALLOWED_ORIGIN   comma-separated site origins that may post, or "*" to
 *                    disable the check. Unset also means open.
 * Secret (never committed):
 *   RESEND_API_KEY   set with `npx wrangler secret put RESEND_API_KEY`
 *
 * Routes:
 *   OPTIONS /  -> 204 with CORS headers (none echoed for an unlisted origin)
 *   POST    /  -> 200 { ok: true } once Resend accepts the message
 *                 403 when ALLOWED_ORIGIN lists origins and the request comes
 *                 from anywhere else, including with no Origin header at all,
 *                 so a scripted POST cannot fill the studio inbox.
 */

const DEFAULT_TO = "ymmsw1@gmail.com";
const DEFAULT_FROM = "Impressed by Renee <onboarding@resend.dev>";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MAX_BODY_CHARS = 16384;
const CLOCK_LABEL = /^([1-9]|1[0-2])(:[0-5][0-9])?\s?([AP]M)$/i;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const REQUIRED = ["name", "contact", "date", "time", "serviceName"];

export default {
  async fetch(request, env = {}) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(env, origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "POST") {
      return json({ ok: false, error: "Use POST with a JSON booking body." }, 405, cors);
    }

    if (!originAllowed(env, origin)) {
      return json({ ok: false, error: "Origin not allowed." }, 403, cors);
    }

    let raw;
    try {
      raw = await request.text();
    } catch (error) {
      return json({ ok: false, error: "Could not read the request body." }, 400, cors);
    }
    if (raw.length > MAX_BODY_CHARS) {
      return json({ ok: false, error: "Booking body is too large." }, 413, cors);
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch (error) {
      return json({ ok: false, error: "Body must be valid JSON." }, 400, cors);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return json({ ok: false, error: "Body must be a JSON object." }, 400, cors);
    }

    /* Honeypot: the form hides a "company" field. Bots fill it, people do not. */
    if (field(payload.company, 120)) {
      return json({ ok: true, skipped: true }, 200, cors);
    }

    const booking = {
      studio: field(payload.studio, 80) || "Impressed by Renee",
      name: field(payload.name, 120),
      contact: field(payload.contact, 160),
      date: field(payload.date, 20),
      dateLabel: field(payload.dateLabel, 80),
      time: field(payload.time, 20),
      serviceName: field(payload.serviceName, 120),
      servicePrice: field(payload.servicePrice, 20),
      deposit: Number(payload.deposit) || 0,
      notes: field(payload.notes, 2000),
      paymentLabel: field(payload.paymentLabel, 60),
      submittedAt: field(payload.submittedAt, 40)
    };

    const missing = REQUIRED.filter(function (key) {
      return !booking[key];
    });
    if (missing.length) {
      return json({ ok: false, error: "Missing required fields: " + missing.join(", ") }, 400, cors);
    }
    if (!DATE_KEY.test(booking.date)) {
      return json({ ok: false, error: "date must look like 2026-12-29." }, 400, cors);
    }
    if (!CLOCK_LABEL.test(booking.time)) {
      return json({ ok: false, error: "time must be a 12-hour label such as 2 PM." }, 400, cors);
    }

    const apiKey = field(env.RESEND_API_KEY, 200);
    if (!apiKey) {
      return json(
        { ok: false, error: "Mail relay is not configured: add the RESEND_API_KEY secret." },
        500,
        cors
      );
    }

    const recipients = list(env.MAIL_TO, DEFAULT_TO);
    const sender = field(env.MAIL_FROM, 200) || DEFAULT_FROM;
    const subject =
      "Booking request — " +
      booking.serviceName +
      " — " +
      (booking.dateLabel || booking.date) +
      " at " +
      booking.time;

    const message = {
      from: sender,
      to: recipients,
      subject: subject,
      text: textBody(booking),
      html: htmlBody(booking)
    };
    if (looksLikeEmail(booking.contact)) message.reply_to = booking.contact;

    let upstream;
    try {
      upstream = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(message)
      });
    } catch (error) {
      return json({ ok: false, error: "Mail relay could not be reached." }, 502, cors);
    }

    if (!upstream.ok) {
      let detail = "";
      try {
        detail = (await upstream.text()).slice(0, 300);
      } catch (error) {
        detail = "";
      }
      return json(
        {
          ok: false,
          error: "Mail relay rejected the message (HTTP " + upstream.status + ").",
          detail: detail
        },
        502,
        cors
      );
    }

    let receipt = {};
    try {
      receipt = await upstream.json();
    } catch (error) {
      receipt = {};
    }
    return json({ ok: true, id: receipt && receipt.id ? receipt.id : "" }, 200, cors);
  }
};

/* ---------- helpers ---------- */

function json(body, status, headers) {
  const merged = Object.assign({ "Content-Type": "application/json; charset=utf-8" }, headers);
  return new Response(JSON.stringify(body), { status: status, headers: merged });
}

/**
 * The allowlist, normalised: lower-case origins with any trailing slash gone.
 * An empty list means the check is off ("*" or unset), which keeps a throwaway
 * local deploy with no ALLOWED_ORIGIN easy to point a preview at.
 */
function allowedOrigins(env) {
  const configured = String(env.ALLOWED_ORIGIN == null ? "" : env.ALLOWED_ORIGIN).trim();
  if (!configured || configured === "*") return [];
  return configured
    .split(",")
    .map(function (value) {
      return value.trim().replace(/\/+$/, "").toLowerCase();
    })
    .filter(Boolean);
}

/** True when the request's Origin is on the list, or when no list is set. */
function originAllowed(env, origin) {
  const list = allowedOrigins(env);
  if (!list.length) return true;
  const clean = String(origin || "")
    .trim()
    .replace(/\/+$/, "")
    .toLowerCase();
  return Boolean(clean) && list.indexOf(clean) !== -1;
}

/**
 * CORS headers for an allowed origin. An unlisted origin gets no
 * Access-Control-Allow-Origin at all, so a browser drops the response on top
 * of the 403 the POST handler already returned.
 */
function corsHeaders(env, origin) {
  const list = allowedOrigins(env);
  const headers = { Vary: "Origin" };
  if (list.length && !originAllowed(env, origin)) return headers;
  headers["Access-Control-Allow-Origin"] = list.length ? String(origin).trim() : "*";
  headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  headers["Access-Control-Allow-Headers"] = "Content-Type, Accept";
  headers["Access-Control-Max-Age"] = "86400";
  return headers;
}

/** Trims, strips control characters (newlines survive), and caps length. */
function field(value, max) {
  return String(value == null ? "" : value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, max || 200);
}

function list(value, fallback) {
  const parts = String(value || "")
    .split(",")
    .map(function (entry) {
      return entry.trim();
    })
    .filter(Boolean);
  return parts.length ? parts : [fallback];
}

function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || "").trim());
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function textBody(booking) {
  return [
    "New booking request from " + booking.studio + ".",
    "",
    "Set: " + booking.serviceName + (booking.servicePrice ? " (" + booking.servicePrice + ")" : ""),
    "When: " + (booking.dateLabel || booking.date) + " at " + booking.time,
    "Payment: " + (booking.paymentLabel || "not specified"),
    "",
    "Name: " + booking.name,
    "Contact: " + booking.contact,
    "",
    "Tech notes:",
    booking.notes || "(none)",
    "",
    "Sent " + (booking.submittedAt || new Date().toISOString())
  ].join("\n");
}

function htmlBody(booking) {
  const rows = [
    ["Set", booking.serviceName + (booking.servicePrice ? " (" + booking.servicePrice + ")" : "")],
    ["When", (booking.dateLabel || booking.date) + " at " + booking.time],
    ["Payment", booking.paymentLabel || "not specified"],
    ["Name", booking.name],
    ["Contact", booking.contact]
  ];
  if (booking.deposit) rows.splice(3, 0, ["Deposit if paying now", "$" + booking.deposit]);

  return (
    "<h2>New booking request</h2>" +
    '<table cellpadding="6" style="border-collapse:collapse;font-family:Georgia,serif">' +
    rows
      .map(function (row) {
        return (
          '<tr><th align="left" style="border-bottom:1px solid #d0bda0">' +
          escapeHtml(row[0]) +
          '</th><td style="border-bottom:1px solid #d0bda0">' +
          escapeHtml(row[1]) +
          "</td></tr>"
        );
      })
      .join("") +
    "</table>" +
    "<p><strong>Tech notes</strong><br>" +
    escapeHtml(booking.notes || "(none)").replace(/\n/g, "<br>") +
    "</p>" +
    '<p style="color:#7a6a55;font-size:12px">Sent ' +
    escapeHtml(booking.submittedAt || new Date().toISOString()) +
    " from " +
    escapeHtml(booking.studio) +
    "</p>"
  );
}

