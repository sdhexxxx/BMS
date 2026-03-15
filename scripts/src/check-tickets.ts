import https from "https";

// BookMyShow mobile API — no Cloudflare, returns clean JSON
const BMS_API_URL =
  "https://in.bookmyshow.com/api/movies-data/showtimes-by-event?" +
  "appCode=MOBAND2&appVersion=14.3.4&language=en" +
  "&eventCode=JCCB&regionCode=COOCHBEHAR&date=20260319";

const BOOKING_URL =
  "https://in.bookmyshow.com/cinemas/mumbai/jaya-cinemas-city-mall-cooch-behar/buytickets/JCCB/20260319";

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

interface ShowDate {
  DispDate: string;
  DateCode: string;
  Day: string;
  isDisabled: boolean;
}

interface BmsApiResponse {
  ShowDetails: unknown[];
  ShowDatesArray: ShowDate[];
  AllShowDatesDisabled: boolean;
}

function httpGet(url: string, headers: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: "GET",
      headers,
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
        }
      });
    });

    req.on("error", reject);
    req.setTimeout(15000, () => {
      req.destroy(new Error("Request timed out"));
    });
    req.end();
  });
}

async function sendTelegramMessage(message: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID");
    return;
  }

  const body = JSON.stringify({
    chat_id: TELEGRAM_CHAT_ID,
    text: message,
    parse_mode: "HTML",
  });

  await new Promise<void>((resolve, reject) => {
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
        res.on("data", (chunk) => (data += chunk));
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

async function checkTickets(): Promise<boolean> {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] Checking BookMyShow API for 19 Mar shows...`);

  const raw = await httpGet(BMS_API_URL, {
    "X-Access-Token": "67x1xa33",
    "X-Region": "COOCHBEHAR",
    Accept: "application/json",
    "User-Agent":
      "Dalvik/2.1.0 (Linux; U; Android 13; Pixel 7 Build/TQ3A.230901.001)",
  });

  const data: BmsApiResponse = JSON.parse(raw);

  const hasShows = data.ShowDetails && data.ShowDetails.length > 0;

  // Find the March 19 date entry
  const mar19 = data.ShowDatesArray?.find((d) => d.DateCode === "20260319");
  const isEnabled = mar19 ? !mar19.isDisabled : false;
  const allDisabled = data.AllShowDatesDisabled === true;

  console.log(`ShowDetails count: ${data.ShowDetails?.length ?? 0}`);
  console.log(`19 Mar date entry: ${JSON.stringify(mar19)}`);
  console.log(`AllShowDatesDisabled: ${allDisabled}`);

  if (hasShows || isEnabled) {
    console.log("SHOWS AVAILABLE! Tickets can be booked.");
    return true;
  }

  console.log("No shows listed yet for 19 Mar.");
  return false;
}

async function main() {
  console.log("=== BookMyShow Ticket Checker ===");
  console.log("Cinema: Jaya Cinemas City Mall, Cooch Behar");
  console.log("Date: Thursday, 19 March 2026");
  console.log("Interval: every 15 minutes");
  console.log("=================================\n");

  // Send startup notification
  await sendTelegramMessage(
    `🎬 <b>Ticket Checker Started</b>\n\n` +
      `🏟 Cinema: Jaya Cinemas City Mall, Cooch Behar\n` +
      `📅 Date: Thursday, 19 March 2026\n` +
      `⏱ Checking every 15 minutes\n\n` +
      `I'll notify you the moment tickets go on sale!`
  );

  let notified = false;
  let checkCount = 0;

  const check = async () => {
    if (notified) return;

    checkCount++;
    console.log(`\n--- Check #${checkCount} ---`);

    try {
      const available = await checkTickets();

      if (available) {
        notified = true;
        await sendTelegramMessage(
          `🎟️ <b>TICKETS AVAILABLE NOW!</b>\n\n` +
            `🏟 Jaya Cinemas City Mall, Cooch Behar\n` +
            `📅 Thursday, 19 March 2026\n\n` +
            `👉 <a href="${BOOKING_URL}">Book Now on BookMyShow</a>\n\n` +
            `⚡ Hurry — grab your seats before they're gone!`
        );
        console.log("Ticket available! Notification sent. Exiting.");
        process.exit(0);
      }
    } catch (err) {
      console.error("Check failed:", err);
      // Don't exit — retry next interval
    }

    const nextCheckTime = new Date(Date.now() + CHECK_INTERVAL_MS).toISOString();
    console.log(`Next check at: ${nextCheckTime}`);
  };

  // Run immediately, then every 15 minutes
  await check();
  setInterval(check, CHECK_INTERVAL_MS);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
