import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "relay1234";

// Entrance animations fade content in from opacity 0; scanning mid-animation
// measures blended colors. Reduced motion disables those animations (which
// users can request too), so axe sees the final rendered palette.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => ({
      target: node.target,
      summary: node.failureSummary,
    })),
  }));

  expect(summary, `Accessibility violations on ${label}`).toEqual([]);
}

async function signUp(page: Page, details: { name: string; email: string }) {
  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill(details.name);
  await page.getByLabel("Work email").fill(details.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create my account" }).click();
}

test.describe("public pages have no detectable accessibility violations", () => {
  test("landing page", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: /The shift ends\./ }),
    ).toBeVisible();
    await expectNoAxeViolations(page, "landing page");
  });

  test("sign-in and sign-up pages", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(
      page.getByRole("heading", { name: "Pick up where you left off." }),
    ).toBeVisible();
    await expectNoAxeViolations(page, "sign-in page");

    await page.goto("/sign-up");
    await expect(
      page.getByRole("heading", { name: "Start handing off cleanly." }),
    ).toBeVisible();
    await expectNoAxeViolations(page, "sign-up page");
  });

  test("not-found page", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "This page is not on your shift." }),
    ).toBeVisible();
    await expectNoAxeViolations(page, "not-found page");
  });

  test("keyboard users can skip to content and see a focus ring", async ({
    page,
  }) => {
    await page.goto("/");

    // First Tab reveals the skip link and moves focus to it.
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to content" });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();

    const outline = await skipLink.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(outline.outlineStyle).not.toBe("none");
    expect(outline.outlineWidth).not.toBe("0px");

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });
});

test("signed-in workspace pages have no detectable accessibility violations", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const suffix = uniqueSuffix();
  const email = `a11y.${suffix}@example.com`;
  const workspaceName = `Accessibility Lab ${suffix}`;

  await signUp(page, { name: "Maya Chen", email });
  await page.waitForURL(/\/onboarding$/);
  await expectNoAxeViolations(page, "onboarding page");

  await page.getByLabel("Workspace name").fill(workspaceName);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.waitForURL(/\/app\/[a-z0-9-]+$/);
  const slug = new URL(page.url()).pathname.replace(/^\/app\//, "");
  const workspaceUrl = `/app/${slug}`;

  await expect(
    page.getByRole("heading", { name: "Your handoff board is clear." }),
  ).toBeVisible();
  await expectNoAxeViolations(page, "workspace overview (empty)");

  // Create a handoff with one urgent item so the detail page has full content.
  await page.goto(`${workspaceUrl}/handoffs/new`);
  await page.getByLabel("Handoff title").fill("Evening → Morning");
  await page
    .getByLabel("Summary")
    .fill("Two open items for the morning shift.");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page
    .getByLabel("Item 1 details")
    .fill("Check again before close and note the temperature.");
  await page.getByLabel("Item 1 priority").selectOption("urgent");
  await page.getByLabel("Item 1 owner").selectOption({ label: "Maya Chen" });
  await page.getByLabel("Item 1 due date").fill("2026-12-31T22:00");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const detailPath = new URL(page.url()).pathname;

  const pages: { path: string; label: string; heading: RegExp }[] = [
    {
      path: workspaceUrl,
      label: "workspace overview (active handoff)",
      heading: /Welcome, Maya/,
    },
    {
      path: `${workspaceUrl}/handoffs`,
      label: "handoffs index",
      heading: /Handoffs/,
    },
    {
      path: detailPath,
      label: "handoff detail",
      heading: /Evening/,
    },
    {
      path: `${workspaceUrl}/handoffs/new`,
      label: "new handoff form",
      heading: /Write the next handoff/,
    },
    {
      path: `${workspaceUrl}/activity`,
      label: "activity log",
      heading: /Activity/,
    },
    {
      path: `${workspaceUrl}/team`,
      label: "team page",
      heading: /Team/,
    },
    {
      path: `${workspaceUrl}/settings`,
      label: "settings page",
      heading: /Settings/,
    },
    {
      path: `${workspaceUrl}/notifications`,
      label: "notifications page",
      heading: /Notifications/,
    },
    {
      path: "/account",
      label: "account page",
      heading: /Account/,
    },
  ];

  for (const target of pages) {
    await page.goto(target.path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoAxeViolations(page, target.label);
  }

  // A workspace-scoped 404 (unknown handoff id) still shows inside the shell.
  await page.goto(`${workspaceUrl}/handoffs/00000000-0000-0000-0000-000000000000`);
  await expect(
    page.getByRole("heading", { name: "This handoff is not in this workspace." }),
  ).toBeVisible();
  await expectNoAxeViolations(page, "workspace handoff not-found");
});
