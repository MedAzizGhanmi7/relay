import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "relay1234";

function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

async function signUp(page: Page, details: { name: string; email: string }) {
  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill(details.name);
  await page.getByLabel("Work email").fill(details.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create my account" }).click();
}

async function createWorkspace(page: Page, name: string) {
  await page.waitForURL(/\/onboarding$/);
  await page.getByLabel("Workspace name").fill(name);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.waitForURL(/\/app\/[a-z0-9-]+$/);
  return new URL(page.url()).pathname.replace(/^\/app\//, "");
}

async function joinThroughInvite(
  browser: Browser,
  inviteUrl: string,
  details: { name: string; email: string },
) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(inviteUrl);
  await page.waitForURL(/\/sign-in\?next=%2Finvite%2F/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.waitForURL(/\/sign-up\?next=/);

  await page.getByLabel("Full name").fill(details.name);
  await page.getByLabel("Work email").fill(details.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create my account" }).click();

  await page.waitForURL(/\/invite\/[A-Za-z0-9_-]{43}$/);
  await page.getByRole("button", { name: "Accept invite" }).click();
  await page.waitForURL(/\/app\/[a-z0-9-]+$/);
  return { context, page };
}

test("two-user notifications: acknowledge and carry-forward notify the author, self actions stay silent, reading clears the count", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const suffix = uniqueSuffix();
  const workspaceName = `Notify Cafe ${suffix}`;

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.notify.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, workspaceName);
  const workspaceUrl = `/app/${slug}`;

  // Owner creates an invite and the second teammate joins.
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/team$`));
  await page.getByRole("button", { name: "Create invite link" }).click();
  const inviteInput = page.getByLabel("Invite link");
  await expect(inviteInput).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/);
  const inviteUrl = await inviteInput.inputValue();

  const { context: samContext, page: samPage } = await joinThroughInvite(
    browser,
    inviteUrl,
    { name: "Sam Rivera", email: `sam.notify.${suffix}@example.com` },
  );
  await expect(
    samPage.getByRole("heading", { name: "Welcome, Sam." }),
  ).toBeVisible();

  // Owner writes the handoff with two open items.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Evening → Morning");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item 2 title").fill("Pastry case low");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(/\/handoffs\/[0-9a-f-]{36}$/);

  // Writing a handoff never notifies the author about their own items.
  await expect(
    page.getByRole("link", { name: "Notifications", exact: true }),
  ).toBeVisible();

  // Sam opens the active handoff and acknowledges the fridge item.
  await samPage.getByRole("link", { name: "Handoffs", exact: true }).click();
  await samPage.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));
  await samPage.getByRole("link", { name: /Open handoff #1:/ }).click();
  await samPage.waitForURL(/\/handoffs\/[0-9a-f-]{36}$/);

  const fridgeRow = samPage.getByRole("listitem").filter({
    has: samPage.getByRole("heading", {
      name: "Fridge reading 9°C",
      exact: true,
    }),
  });
  await fridgeRow
    .getByRole("button", { name: "Acknowledge", exact: true })
    .click();
  await expect(
    fridgeRow.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();

  // Sam's own action creates no notification for Sam.
  await expect(
    samPage.getByRole("link", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await samPage
    .getByRole("link", { name: "Notifications", exact: true })
    .click();
  await samPage.waitForURL(new RegExp(`${workspaceUrl}/notifications$`));
  await expect(samPage.getByText("You're all caught up.")).toBeVisible();
  await expect(samPage.getByText(/Sam Rivera acknowledged/)).toHaveCount(0);

  // Maya reloads and sees a server-rendered unread bell, then the notification.
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Notifications, 1 unread", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Notifications, 1 unread", exact: true })
    .click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/notifications$`));

  const acknowledgedRow = page
    .getByRole("listitem")
    .filter({ hasText: "Sam Rivera acknowledged" })
    .filter({ hasText: "Fridge reading 9°C" });
  await expect(acknowledgedRow).toContainText("Sam Rivera acknowledged");
  await expect(acknowledgedRow).toContainText("Handoff #1");
  await expect(page.getByText("New", { exact: true })).toHaveCount(0);

  // Opening the inbox marks everything read and clears the bell.
  await expect(
    page.getByRole("link", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("All caught up")).toBeVisible();

  // Sam writes the next handoff, carrying both unresolved items forward.
  await samPage.getByRole("link", { name: "Handoffs", exact: true }).click();
  await samPage.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));
  await samPage.getByRole("link", { name: "New handoff", exact: true }).click();
  await samPage.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await samPage.getByLabel("Handoff title").fill("Morning → Evening");
  await samPage.getByLabel("Item 1 title").fill("Fresh batch prep");
  await samPage.getByRole("button", { name: "Create handoff" }).click();
  await samPage.waitForURL(/\/handoffs\/[0-9a-f-]{36}$/);

  // Each carried item notifies the original author once for the new handoff.
  await page.goto(workspaceUrl);
  await expect(
    page.getByRole("link", { name: "Notifications, 2 unread", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Notifications, 2 unread", exact: true })
    .click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/notifications$`));

  const carriedFridge = page
    .getByRole("listitem")
    .filter({ hasText: "Sam Rivera carried" })
    .filter({ hasText: "Fridge reading 9°C" });
  const carriedPastry = page
    .getByRole("listitem")
    .filter({ hasText: "Sam Rivera carried" })
    .filter({ hasText: "Pastry case low" });
  await expect(carriedFridge).toHaveCount(1);
  await expect(carriedFridge).toContainText("Handoff #2");
  await expect(carriedPastry).toHaveCount(1);
  await expect(carriedPastry).toContainText("Handoff #2");

  await expect(
    page.getByRole("link", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("All caught up")).toBeVisible();

  await samContext.close();
});
