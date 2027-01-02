import { expect, test, type Page } from "@playwright/test";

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

function itemRow(page: Page, title: string) {
  return page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  });
}

test("creates a handoff with validation, updates the overview, and unlocks the Handoffs nav", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = uniqueSuffix();
  const workspaceName = `Bluebird Cafe ${suffix}`;

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.handoffs.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, workspaceName);
  const workspaceUrl = `/app/${slug}`;

  // Fresh workspace: empty overview, progress at 2 of 4, real Handoffs nav link.
  await expect(
    page.getByRole("heading", { name: "Your handoff board is clear." }),
  ).toBeVisible();
  await expect(page.getByText("2 of 4")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Handoffs", exact: true }),
  ).toBeVisible();

  // Overview → new handoff.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await expect(
    page.getByRole("heading", { name: "Write the next handoff." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Handoffs", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  // Server-side validation: title and item title are required.
  await page.getByRole("button", { name: "Create handoff" }).click();
  await expect(page.getByText("Give this handoff a title.")).toBeVisible();
  await expect(
    page.getByText("Item title must be at least 2 characters."),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${workspaceUrl}/handoffs/new`);

  // Fill the handoff and its first item.
  await page.getByLabel("Handoff title").fill("Evening → Morning");
  await page.getByLabel("Summary").fill("Two open items for the morning shift.");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page
    .getByLabel("Item 1 details")
    .fill("Check again before close and note the temperature.");
  await page.getByLabel("Item 1 priority").selectOption("urgent");
  await page.getByLabel("Item 1 owner").selectOption({ label: "Maya Chen" });
  await page.getByLabel("Item 1 due date").fill("2026-12-31T22:00");

  // Add a second item row.
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByLabel("Item 2 title")).toBeVisible();
  await page.getByLabel("Item 2 title").fill("Delivery short two trays");
  await page.getByLabel("Item 2 priority").selectOption("high");
  await page.getByRole("button", { name: "Create handoff" }).click();

  // Redirects to the handoff detail page.
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const detailPath = new URL(page.url()).pathname;
  await expect(
    page.getByRole("heading", { level: 1, name: "Evening → Morning" }),
  ).toBeVisible();
  await expect(page.getByText("Handoff #1", { exact: true })).toBeVisible();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Two open items for the morning shift."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Handoffs", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  // Counts and item details (priority, owner, due time, details).
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Acknowledged: 0" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 0" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Carried forward: 0" }),
  ).toBeVisible();

  const fridge = itemRow(page, "Fridge reading 9°C");
  await expect(fridge.getByText("Open", { exact: true })).toBeVisible();
  await expect(fridge.getByText("Urgent", { exact: true })).toBeVisible();
  await expect(fridge.getByText("Maya Chen")).toBeVisible();
  await expect(fridge.getByText(/Due:/)).toBeVisible();
  await expect(fridge.getByText("UTC")).toBeVisible();
  await expect(
    fridge.getByText("Check again before close and note the temperature."),
  ).toBeVisible();

  const trays = itemRow(page, "Delivery short two trays");
  await expect(trays.getByText("High", { exact: true })).toBeVisible();
  await expect(trays.getByText("Unassigned")).toBeVisible();

  // Overview: empty state is gone; active handoff card shows title, summary, counts, link.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("heading", { name: "Your handoff board is clear." }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Evening → Morning" }),
  ).toBeVisible();
  await expect(
    page.getByText("Two open items for the morning shift."),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Acknowledged: 0" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 0" })).toBeVisible();
  const openHandoff = page.getByRole("link", { name: "Open handoff" });
  await expect(openHandoff).toBeVisible();
  await expect(openHandoff).toHaveAttribute("href", detailPath);
  await expect(page.getByText("3 of 4")).toBeVisible();

  // Handoffs index lists the active handoff and links to detail.
  await page.getByRole("link", { name: "Handoffs", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));
  await expect(
    page.getByRole("heading", { name: "Shift handoffs." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Active handoff" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Evening → Morning", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Evening → Morning", exact: true }).click();
  await page.waitForURL((url) => url.pathname === detailPath);
});

test("the next handoff supersedes the active one and carries unresolved items forward", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = uniqueSuffix();

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.carry.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, `Carry Cafe ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  // First handoff with two open items.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Day → Night");
  await page.getByLabel("Summary").fill("First shift notes.");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page.getByLabel("Item 1 priority").selectOption("high");
  await page.getByLabel("Item 1 owner").selectOption({ label: "Maya Chen" });
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item 2 title").fill("Pastry case low");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const firstDetailPath = new URL(page.url()).pathname;
  await expect(
    page.getByRole("heading", { level: 1, name: "Day → Night" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();

  // Next handoff from the overview shows the supersession notice.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("heading", { name: "Day → Night" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await expect(
    page.getByText("This supersedes “Day → Night”."),
  ).toBeVisible();
  await expect(
    page.getByText(
      "2 unresolved items will carry forward as open items in the new handoff.",
    ),
  ).toBeVisible();

  // Create the second handoff with one fresh item.
  await page.getByLabel("Handoff title").fill("Night → Day");
  await page.getByLabel("Summary").fill("Second shift notes.");
  await page.getByLabel("Item 1 title").fill("Restock napkins");
  await page.getByLabel("Item 1 priority").selectOption("urgent");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const secondDetailPath = new URL(page.url()).pathname;
  expect(secondDetailPath).not.toBe(firstDetailPath);

  // New handoff: 3 open (2 carried + 1 fresh), carried copies are open again.
  await expect(
    page.getByRole("heading", { level: 1, name: "Night → Day" }),
  ).toBeVisible();
  await expect(page.getByText("Handoff #2", { exact: true })).toBeVisible();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 3" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Acknowledged: 0" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 0" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Carried forward: 0" }),
  ).toBeVisible();

  const carriedFridge = itemRow(page, "Fridge reading 9°C");
  await expect(carriedFridge.getByText("Open", { exact: true })).toBeVisible();
  await expect(
    carriedFridge.getByText("Carried from earlier handoff"),
  ).toBeVisible();
  await expect(carriedFridge.getByText("High", { exact: true })).toBeVisible();
  await expect(carriedFridge.getByText("Maya Chen")).toBeVisible();

  const carriedPastry = itemRow(page, "Pastry case low");
  await expect(
    carriedPastry.getByText("Carried from earlier handoff"),
  ).toBeVisible();

  const fresh = itemRow(page, "Restock napkins");
  await expect(fresh.getByText("Open", { exact: true })).toBeVisible();
  await expect(fresh.getByText("Urgent", { exact: true })).toBeVisible();
  await expect(
    fresh.getByText("Carried from earlier handoff"),
  ).toHaveCount(0);

  // Index: active handoff pinned; completed handoff listed with carried count.
  await page.getByRole("link", { name: "Handoffs", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));

  const activeCard = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Night → Day", exact: true }),
  });
  await expect(activeCard.getByText("Active", { exact: true })).toBeVisible();
  await expect(activeCard.getByText("3 open")).toBeVisible();

  const completedCard = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Day → Night", exact: true }),
  });
  await expect(
    completedCard.getByText("Completed", { exact: true }),
  ).toBeVisible();
  await expect(completedCard.getByText("2 carried")).toBeVisible();

  // Completed handoff is read-only history; its items were carried forward.
  await completedCard
    .getByRole("link", { name: "Day → Night", exact: true })
    .click();
  await page.waitForURL((url) => url.pathname === firstDetailPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Day → Night" }),
  ).toBeVisible();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(
    page.getByText(/This handoff is completed and read-only/),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Carried forward: 2" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 0" })).toBeVisible();
  await expect(
    itemRow(page, "Fridge reading 9°C").getByText("Carried forward", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    itemRow(page, "Pastry case low").getByText("Carried forward", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Acknowledge" })).toHaveCount(0);

  // Overview now points at the second handoff.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("heading", { name: "Night → Day" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 3" })).toBeVisible();
  await expect(page.getByText("3 of 4")).toBeVisible();
});

test("unknown and malformed handoff ids return 404", async ({ page }) => {
  const suffix = uniqueSuffix();

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.404.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, `Missing Handoff Cafe ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  const malformed = await page.goto(`${workspaceUrl}/handoffs/not-a-uuid`);
  expect(malformed?.status()).toBe(404);
  await expect(
    page.getByRole("heading", {
      name: "This handoff is not in this workspace.",
    }),
  ).toBeVisible();

  const unknown = await page.goto(
    `${workspaceUrl}/handoffs/00000000-0000-4000-8000-000000000000`,
  );
  expect(unknown?.status()).toBe(404);
  await expect(
    page.getByRole("heading", {
      name: "This handoff is not in this workspace.",
    }),
  ).toBeVisible();
});
