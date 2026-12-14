const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
  try {
    const p = await b.newPage({ viewport: { width: 1250, height: 850 } });
    const port = Number(process.env.QA_PORT);
    assert.ok(port > 0 && port !== 18090, "Use verify_browser.py with an isolated DB");
    const base = "http://127.0.0.1:" + port + "/sofia/";
    p.on("pageerror", (e) => {
      console.error(e.stack);
      process.exitCode = 1;
    });
    p.on("response", (r) => {
      if (r.status() >= 400) console.log("failed", r.url(), r.status());
    });
    p.setDefaultTimeout(6000);
    const person = async () => await (await p.request.get(base + "../api/sofia/person/7")).json();
    const team = async () =>
      (await (await p.request.get(base + "../api/sofia/team")).json()).people[6];
    const view = async (s) => {
      await p.goto(base + "motion.html?id=7#" + s);
      await p.waitForSelector("body[data-view=" + s + "] h1");
    };
    const panel = async (s) => {
      await p.goto(base + "#" + s + "/7");
      await p.waitForSelector("body[data-screen=" + s + "] .desk");
    };
    const cohort = await (await p.request.get(base + "../api/sofia/team")).json();
    await p.goto(base + "motion.html?id=1#passport");
    for (const x of cohort.people) {
      if (x.id > 1) {
        await p.click(".account");
        await p.click('#accounts button[data-profile="' + x.id + '"]');
      }
      await p.waitForSelector('a#team[href="./#team/' + x.id + '"]');
      assert.equal(await p.textContent("#left h1"), x.name);
      const attrs = [];
      for (const v of ["passport", "about", "tips", "chat", "map"]) {
        await p.evaluate((v) => (location.hash = v), v);
        await p.waitForSelector('body[data-view="' + v + '"] h1');
        if (v !== "map") attrs.push(await p.locator("#art").boundingBox());
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        if (v === "about") assert.ok((await p.locator(".journal article").count()) >= 2);
        if (v === "tips") {
          await p.click("[data-advice=mentor]");
          assert.equal(await p.locator("#mentorNotes article").count(), x.observations);
        }
        if (v === "map") {
          await p.waitForSelector(".careers");
          assert.ok((await p.locator(".careers .item").count()) >= 3);
          await p.click("[data-do=compare]");
          await p.click('[data-do="role:1"]');
          await p.waitForSelector(".pcTabs");
        }
      }
      assert.ok(attrs.every((r) => JSON.stringify(r) === JSON.stringify(attrs[0])));
      await p.evaluate(() => (location.hash = "passport"));
      await p.waitForSelector('body[data-view="passport"] h1');
      console.log("ok", x.id, x.observations);
    }

    await view("about");
    await p.click(".shareEnergy summary");
    await p.click(".shareEnergy label:nth-child(4) span");
    await p.click(".shareEnergy button");
    await p.waitForSelector(".shareEnergy summary:has-text('4/5')");
    assert.equal((await team()).support, false);
    await view("tips");
    await p.click("[data-advice=plan]");
    await p.click("#recordOutcome");
    await p.fill(
      "#note",
      "Я предложила двум людям пересказать действие кнопки. Оба правильно назвали следующий шаг. Мне понравилось сравнивать ответы.",
    );
    await p.click("#saveNote");
    await p.waitForSelector("#reviewRequest", { timeout: 60000 });
    await p.click("#reviewRequest");
    await p.waitForSelector("#mentorForm .attachment");
    await p.fill("#mentorForm textarea", "Разберём второй шаг вместе?");
    await p.click("#mentorForm .sendMessage");
    await p.waitForSelector('#mentorLog :text("Разберём второй шаг вместе?")');
    assert.equal((await team()).outcomes, 2);
    console.log("participant -> team ok");
    await panel("studio");
    await p.waitForSelector('.note :text("Разберём второй шаг вместе?")');
    await p.fill("#letter", "Покажите, какие слова повторили оба читателя.");
    await p.click("[data-cmd=publish]");
    await p.waitForSelector('.note :text("Покажите, какие слова")');
    assert.equal((await team()).pending, 0);
    await p.selectOption("#letterType", "observation");
    await p.fill(
      "#letter",
      "Проверка на двух читателях показала, что ожидание совпало с результатом.",
    );
    await p.click("[data-cmd=publish]");
    await p.waitForSelector('#studioNotes :text("Проверка на двух читателях")');
    await view("chat");
    await p.click("#mentorThread");
    await p.waitForSelector('#mentorLog :text("Покажите, какие слова")');
    await view("tips");
    await p.click("[data-advice=mentor]");
    await p.waitForSelector('#mentorNotes :text("Проверка на двух читателях")');
    await p.locator("#mentorNotes [data-mentor-note]").first().click();
    await p.click("#saveNote");
    await p.waitForSelector('#mentorNotes a[href="#about"]', { timeout: 60000 });
    assert.ok((await person()).facts[0].mentor_ref);
    console.log("team -> mentor chat, note -> passport ok");
    await panel("team");
    for (let j = 0; j < 7; j++) {
      await p.selectOption("#chapter", String(j));
      assert.equal(await p.locator(".analysis:not([inert])").count(), 1);
    }
    await p.click("[data-cmd=reader]");
    await p.click("[data-cmd=next]");
    await p.click("[data-cmd=close]");
    await panel("people");
    await p.fill("#search", "Кира");
    assert.equal(await p.locator(".rosterRow").count(), 1);
    await panel("studio");
    await p.locator("[data-cmd=consult-result]").first().click();
    await p.waitForSelector("#transcript");
    assert.match(await p.inputValue("#transcript"), /предложила/);
    await p.locator("[data-cmd=transfer]").first().click();
    await p.waitForSelector("#letter");
    assert.ok(await p.inputValue("#letter"));
    await p.click("[data-cmd=review-draft]");
    await p.waitForSelector("#audit");
    assert.ok(await p.inputValue("#audit"));
    await panel("lab");
    await p.locator("[data-cmd=audit-result]").first().click();
    await p.waitForSelector("#audit");
    console.log("charts, people, report, copilot -> studio -> inspector, lab -> inspector ok");
    await panel("pulse");
    assert.equal(await p.innerText(".desk h1"), "Pulse");
    const offsets = () =>
      p.evaluate(() => [scrollY, document.querySelector(".pulse .queue").scrollTop]);
    for (const width of [1250, 390]) {
      await p.setViewportSize({ width, height: 740 });
      const row = p.locator("#queue a:not(.picked)").nth(11);
      const href = await row.getAttribute("href");
      await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const before = await offsets();
      assert.ok(before[0] > 0 && (width > 1190 || before[1] > 0));
      await row.click();
      await p.waitForSelector('#queue .picked[href="' + href + '"]');
      assert.deepEqual(await offsets(), before);
      const filter = p.locator('.filters button[data-val="Мало сил"]');
      await filter.evaluate((el) => el.scrollIntoView({ block: "start" }));
      const [top] = await offsets();
      await filter.click();
      await p.waitForSelector('.filters .primary[data-val="Мало сил"]');
      assert.equal((await offsets())[0], top);
      await p.click('.filters button[data-val="Все"]');
      await p.waitForSelector('.filters .primary[data-val="Все"]');
    }
    console.log("Pulse selection and filter scroll positions ok");

    // Both sides keep writing while the other browser sends a message.
    await p.setViewportSize({ width: 1250, height: 850 });
    await view("chat");
    await p.click("#mentorThread");
    const desk = await b.newPage();
    desk.setDefaultTimeout(18000);
    await desk.goto(base + "#studio/7");
    const draft = async (page, selector, value) => {
      const input = page.locator(selector);
      await input.fill(value);
      await input.evaluate((el) => el.setSelectionRange(2, 5));
      return async () =>
        assert.deepEqual(
          await input.evaluate((el) => [
            document.activeElement === el,
            el.value,
            el.selectionStart,
            el.selectionEnd,
          ]),
          [true, value, 2, 5],
        );
    };
    const checkMember = await draft(p, "#mentorForm textarea", "Черновик участника");
    await desk.fill("#letter", "Предлагаю обсудить ещё один вариант.");
    await desk.click("[data-cmd=publish]");
    await p.waitForSelector('#mentorLog :text("Предлагаю обсудить ещё один вариант.")', {
      timeout: 18000,
    });
    await checkMember();
    const checkStudio = await draft(desk, "#letter", "Черновик ментора");
    await p.fill("#mentorForm textarea", "Давайте сравним обе формулировки.");
    await p.click("#mentorForm .sendMessage");
    await desk.waitForSelector('.note :text("Давайте сравним обе формулировки.")');
    await checkStudio();
    await desk.close();
    console.log("Live mentor replies preserve drafts and selections in both browsers");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
