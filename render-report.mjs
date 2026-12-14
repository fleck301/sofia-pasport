import { chromium } from "playwright";
import { slide, deckCSS } from "./web/sofia/deck.js";
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
let p = JSON.parse(input);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  await page.setContent(
    `<!doctype html><meta charset="utf-8"><style>@page{size:1280px 720px;margin:0}body{margin:0}${deckCSS}</style><div class="paper">${p.pages.map((s) => slide(p, s)).join("")}</div>`,
  );
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => document.fonts.ready);
  if (
    await page
      .locator(".copy")
      .evaluateAll((els) =>
        els.some((el) => el.offsetHeight > 555 || el.scrollWidth > el.clientWidth + 2),
      )
  )
    throw Error("Слайд выходит за область печати");
  process.stdout.write(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
} finally {
  await browser.close();
}
