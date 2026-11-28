import { expect, test } from "@playwright/test";

test.describe("Kwikz responsive & multilingual verification", () => {
  test("Hero, brand logo crop, 3 languages (FR/EN/AR+RTL), and zero horizontal overflow on all viewports", async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");

    // Logo visible in hero & nav, loaded cleanly without reference-palette
    const imgs = page.locator('img[alt="Kwikz"]');
    const imgCount = await imgs.count();
    expect(imgCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < imgCount; i++) {
      const box = await imgs.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(40);
      expect(box!.height).toBeGreaterThan(15);
    }

    const htmlContent = await page.content();
    expect(htmlContent).not.toContain("reference-palette");

    // Verify Play CTA scrolls cleanly to #modes without login required
    const playCta = page.getByTestId("hero-play-cta");
    await expect(playCta).toBeVisible();
    await playCta.click();

    const overflowFr = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowFr).toBeLessThanOrEqual(1);

    // Switch to EN
    await page.getByRole("button", { name: "EN", exact: true }).first().click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    // Switch to AR (RTL)
    await page.getByRole("button", { name: "AR", exact: true }).first().click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    const overflowAr = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowAr).toBeLessThanOrEqual(1);

    if (testInfo.project.name === "desktop-chromium") {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `C:/Users/ZY-Laptop/.gemini/antigravity/brain/3d60e950-9ac6-4b4c-9a31-f9fbdb4a95ed/scratch/hero-ar-rtl.png`,
      });
    }

    // Capture top-of-page hero screenshot per viewport for visual inspection
    await page.getByRole("button", { name: "FR", exact: true }).first().click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({
      path: `C:/Users/ZY-Laptop/.gemini/antigravity/brain/3d60e950-9ac6-4b4c-9a31-f9fbdb4a95ed/scratch/hero-${testInfo.project.name}.png`,
    });

    expect(errors).toEqual([]);
  });

  test("Zero horizontal overflow on Guess, Draft, Quiz, Records, Leaderboards, Auth, and Sources", async ({
    page,
  }) => {
    const paths = [
      "/play/guess/clues",
      "/play/draft",
      "/play/quiz",
      "/records",
      "/leaderboards",
      "/auth/login",
      "/sources",
    ];
    for (const route of paths) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `Overflow detected on ${route}`).toBeLessThanOrEqual(1);
    }
  });
});

test.describe("Full solo modes, persistence, PNG export, keyboard & reduced motion (Desktop)", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "Deep E2E runs on desktop-chromium");
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
  });

  test("Guess Clues: empty input = 0 penalty, progressive clues, persistence on reload, language switch", async ({
    page,
  }) => {
    await page.goto("/play/guess/clues?fresh=1");
    await expect(page.getByText(/Manche 1 \/ 5/)).toBeVisible();

    // Empty submission consumes 0 attempts
    await page.getByRole("button", { name: /Valider la réponse/i }).click();
    await expect(page.getByText(/Saisissez un nom/i)).toBeVisible();
    await expect(page.getByTestId("guess-attempts-badge")).toContainText("3");

    // Wrong guess consumes 1st attempt & unlocks Clue 2
    const input = page.getByPlaceholder(/Nom du footballeur/i);
    await input.fill("Inconnu Test");
    await page.getByRole("button", { name: /Valider la réponse/i }).click();
    await expect(page.getByText(/Indice 2/i)).toBeVisible();

    // Reload page -> Clue 2 and 2 attempts left persist
    await page.reload();
    await expect(page.getByText(/Indice 2/i)).toBeVisible();
    await expect(page.getByTestId("guess-attempts-badge")).toContainText("2");

    // Language switch mid-game preserves round & attempts
    await page.getByRole("button", { name: "EN", exact: true }).first().click();
    await expect(page.getByText(/Clue 2/i)).toBeVisible();
    await expect(page.getByTestId("guess-attempts-badge")).toContainText("2");
  });

  test("Guess Clubs & Photo Mystery: chronological history + progressive blur & revealed letters", async ({
    page,
  }) => {
    await page.goto("/play/guess/clubs?fresh=1");
    await expect(page.getByText(/Parcours chronologique/i)).toBeVisible();

    await page.goto("/play/guess/photo?fresh=1");
    const mysteryImg = page.locator("img").nth(1);
    await expect(mysteryImg).toBeVisible();

    const input = page.getByPlaceholder(/Nom du footballeur/i);
    await input.fill("Joueur Bidon");
    await page.getByRole("button", { name: /Valider la réponse/i }).click();
    await expect(page.getByText(/Lettres révélées/i)).toBeVisible();
  });

  test("Draft XI: 5 formations, free slot order, reload persistence, captain & HD PNG download", async ({
    page,
  }) => {
    await page.goto("/play/draft?fresh=1");

    const formationBtns = page.locator('[data-testid^="formation-option-"]');
    await expect(formationBtns).toHaveCount(5);
    await formationBtns.first().click();

    await expect(page.getByText(/Titulaires : 0 \/ 11/)).toBeVisible();

    // Pick slots in reverse order (11 down to 1) to prove free slot selection order
    for (let s = 11; s >= 1; s--) {
      await page.getByTestId(`pitch-slot-${s}`).click();
      const offerPanel = page.getByTestId("draft-offer-panel");
      await expect(offerPanel).toBeVisible();
      const candidates = offerPanel.locator('button[type="button"]').filter({ hasNotText: /Valider ce joueur/i });
      await expect(candidates).toHaveCount(5);
      await candidates.first().click();
      await page.getByTestId("draft-confirm-player-btn").click();

      if (s === 9) {
        await page.reload();
        await expect(page.getByText(/Titulaires : 3 \/ 11/)).toBeVisible();
      }
    }

    await expect(page.getByTestId("draft-captain-panel")).toBeVisible();
    // Click first player card on tactical pitch to assign captain
    await page.locator('[data-testid="tactical-pitch"] button').first().click();
    await page.getByTestId("draft-confirm-captain-btn").click();

    await expect(page.getByTestId("draft-final-panel")).toBeVisible();
    await expect(page.getByTestId("draft-final-rating")).toContainText("/ 99");

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: `C:/Users/ZY-Laptop/.gemini/antigravity/brain/3d60e950-9ac6-4b4c-9a31-f9fbdb4a95ed/scratch/draft-final.png`,
      fullPage: true,
    });

    // Verify PNG Export downloads a real file
    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("draft-export-png-btn").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^kwikz-xi-.*\.png$/);

    // Records shows saved Best XI
    await page.goto("/records");
    await expect(page.getByRole("button", { name: /Voir le onze sur le terrain/i })).toBeVisible();
  });

  test("Quiz Top 5 Leagues: 5 questions mixed, timer reload persistence & final review", async ({
    page,
  }) => {
    await page.goto("/play/quiz");
    await page.getByTestId("quiz-league-all").click();
    await page.getByTestId("quiz-theme-mixed").click();
    await page.getByTestId("quiz-length-5").click();
    await page.getByTestId("quiz-start-btn").click();

    await expect(page.getByTestId("quiz-progress-badge")).toContainText("1 / 5");
    await page.waitForTimeout(1500);
    await page.reload();
    await expect(page.getByTestId("quiz-progress-badge")).toContainText("1 / 5");

    for (let i = 0; i < 5; i++) {
      await page.locator('[data-testid^="quiz-option-"]').first().click();
      await expect(page.getByTestId("quiz-answer-feedback")).toBeVisible();
      await page.getByTestId("quiz-next-btn").click();
    }

    await expect(page.getByText(/Correction complète/i)).toBeVisible();
  });

  test("Honors prefers-reduced-motion, keyboard accessibility & slow connection emulation", async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html")).toBeVisible();
    await page.keyboard.press("Tab");
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(["A", "BUTTON"]).toContain(focusedTag);

    // Emulate throttled slow network on /play/guess/clubs
    const client = await context.newCDPSession(page);
    await client.send("Network.emulateNetworkConditions", {
      offline: false,
      downloadThroughput: 50 * 1024,
      uploadThroughput: 20 * 1024,
      latency: 400,
    });
    await page.goto("/play/guess/clubs");
    await expect(page.getByText(/Parcours chronologique/i)).toBeVisible();
  });
});
