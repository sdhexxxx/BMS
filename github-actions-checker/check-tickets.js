// BookMyShow Ticket Checker
// Checks Jaya Cinemas City Mall, Cooch Behar — Thursday 19 March 2026
// Sends a Telegram notification when tickets become available.

import https from "https";

const BMS_API_URL =
  "https://in.bookmyshow.com/api/movies-data/showtimes-by-event?" +
  "appCode=MOBAND2&appVersion=14.3.4&language=en" +
  "&eventCode=JCCB&regionCode=COOCHBEHAR&date=20260319";

const BOOKING_URL =
  "https://in.bookmyshow.com/cinemas/mumbai/jaya-cinemas-city-mall-cooch-behar/buytickets/JCCB/20260319";

const { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;

function httpGet(url, headers) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = https.request(
      {
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        method: "GET",
        headers,
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(data);
          else reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(15000, () => req.destroy(new Error("Timeout")));
    req.end();
  });
}

function sendTelegram(message) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      chat_id: TELEGRAM_CHAT_ID,
      text: message,
      parse_mode: "HTML",
    });
    const req = https.request(
      {
        hostname: "api.telegram.org",
        path: `/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          if (res.statusCode === 200) {
            console.log("Telegram notification sent!");
          } else {
            console.error(`Telegram error ${res.statusCode}: ${data}`);
          }
          resolve();
        });
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  console.log(`[${new Date().toISOString()}] Checking BookMyShow for 19 Mar shows...`);

  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.error("Error: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be set as secrets.");
    process.exit(1);
  }

  const raw = await httpGet(BMS_API_URL, {
    "X-Access-Token": "67x1xa33",
    "X-Region": "COOCHBEHAR",
    Accept: "application/json",
    "User-Agent":
      "Dalvik/2.1.0 (Linux; U; Android 13; Pixel 7 Build/TQ3A.230901.001)",
  });

  const data = JSON.parse(raw);
  const hasShows = Array.isArray(data.ShowDetails) && data.ShowDetails.length > 0;
  const mar19 = data.ShowDatesArray?.find((d) => d.DateCode === "20260319");
  const isEnabled = mar19 ? !mar19.isDisabled : false;

  console.log(`ShowDetails count: ${data.ShowDetails?.length ?? 0}`);
  console.log(`19 Mar entry: ${JSON.stringify(mar19)}`);

  if (hasShows || isEnabled) {
    console.log("TICKETS AVAILABLE! Sending Telegram notification...");
    await sendTelegram(
      `🎟️ <b>TICKETS AVAILABLE NOW!</b>\n\n` +
        `🏟 Jaya Cinemas City Mall, Cooch Behar\n` +
        `📅 Thursday, 19 March 2026\n\n` +
        `👉 <a href="${BOOKING_URL}">Book Now on BookMyShow</a>\n\n` +
        `⚡ Hurry — grab your seats before they're gone!`
    );
  } else {
    console.log("No shows available yet for 19 Mar. Will check again in 15 minutes.");
  }
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
