const { chromium } = require("playwright");

const URL = "https://sabarimalaonline.org/#/darshan";
const TARGET_DATE = "2026-12-22";
const TARGET_ROUTE = "Erumely - Kalaketti Traditional Path - 46 Kms";

async function sendTelegram(message) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.log("Telegram secrets not configured; skipping alert:", message);
    return;
  }

  const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      disable_web_page_preview: false,
    }),
  });

  if (!res.ok) {
    throw new Error(`Telegram API error: ${res.status} ${await res.text()}`);
  }
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  try {
    await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(2500);

    // Try setting date input directly if present, or interacting with date picker
    const dateInput = page.locator('input[type="date"], input[formcontrolname*="date" i], input[placeholder*="date" i]').first();
    if (await dateInput.count()) {
      await dateInput.fill(TARGET_DATE);
      await dateInput.dispatchEvent("change");
    }

    // Select route dropdown if visible
    const routeSelect = page.locator("select").first();
    if (await routeSelect.count()) {
      const options = await routeSelect.locator("option").allTextContents();
      const matched = options.find((opt) => opt.toLowerCase().includes("pamba") || opt.includes(TARGET_ROUTE));
      if (matched) {
        await routeSelect.selectOption({ label: matched.trim() });
        await routeSelect.dispatchEvent("change");
      }
    }

    await page.waitForTimeout(3000);
    await page.screenshot({ path: "latest-check.png", fullPage: true });

    const bodyText = (await page.locator("body").innerText()).toLowerCase();

    // Adjust phrases once you see how the portal renders available vs unavailable slots
    const noSlotIndicators = [
      "no slot",
      "slots not available",
      "slot not available",
      "quota full",
      "booking closed",
      "not available",
    ];

    const hasExplicitNoSlot = noSlotIndicators.some((phrase) => bodyText.includes(phrase));
    const mentionsDec22 = bodyText.includes("22") && (bodyText.includes("dec") || bodyText.includes("12/22") || bodyText.includes("2026-12-22"));

    if (mentionsDec22 && !hasExplicitNoSlot) {
      await sendTelegram(
        `Sabarimala Virtual-Q check (${TARGET_DATE}, ${TARGET_ROUTE}): Possible slot availability detected! Check now: ${URL}`
      );
      console.log("Alert sent: possible availability.");
    } else {
      console.log("No slots detected for 22 Dec 2026 yet.");
    }
  } finally {
    await browser.close();
  }
}

run().catch(async (err) => {
  console.error("Check failed:", err);
  await sendTelegram(`Sabarimala watcher error: ${err.message}`).catch(() => {});
  process.exit(1);
});
