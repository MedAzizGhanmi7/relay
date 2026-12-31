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

test("acknowledges, resolves, reopens, and re-resolves with receipts and counters, then adds an item mid-shift", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const suffix = uniqueSuffix();

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.items.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, `Items Cafe ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  // Active handoff with two open items for two people to work through.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Evening → Morning");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item 2 title").fill("Pastry case low");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const detailPath = new URL(page.url()).pathname;

  const fridge = itemRow(page, "Fridge reading 9°C");
  const pastry = itemRow(page, "Pastry case low");

  // Open: Acknowledge and Resolve are offered; no receipts yet.
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();
  await expect(fridge.getByText("Open", { exact: true })).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Reopen", exact: true }),
  ).toHaveCount(0);
  await expect(fridge.getByText(/acknowledged at/)).toHaveCount(0);
  await expect(fridge.getByText(/resolved at/)).toHaveCount(0);

  // Acknowledge: only Resolve remains valid, and a receipt appears.
  await fridge
    .getByRole("button", { name: "Acknowledge", exact: true })
    .click();
  await expect(page.getByRole("group", { name: "Open: 1" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Acknowledged: 1" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 0" })).toBeVisible();
  await expect(fridge.getByText("Acknowledged", { exact: true })).toBeVisible();
  await expect(fridge.getByText(/Maya Chen\s+acknowledged at/)).toBeVisible();
  await expect(fridge.getByText(/resolved at/)).toHaveCount(0);
  await expect(
    fridge.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toHaveCount(0);
  await expect(
    fridge.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Reopen", exact: true }),
  ).toHaveCount(0);

  // Acting on one item leaves the other item's state and actions alone.
  await expect(pastry.getByText("Open", { exact: true })).toBeVisible();
  await expect(
    pastry.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toBeVisible();
  await expect(
    pastry.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();
  await expect(pastry.getByText(/acknowledged at/)).toHaveCount(0);

  // Resolve: both receipts stay visible; only Reopen is offered.
  await fridge.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect(page.getByRole("group", { name: "Open: 1" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Acknowledged: 0" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(fridge.getByText("Resolved", { exact: true })).toBeVisible();
  await expect(fridge.getByText(/Maya Chen\s+acknowledged at/)).toBeVisible();
  await expect(fridge.getByText(/Maya Chen\s+resolved at/)).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toHaveCount(0);
  await expect(
    fridge.getByRole("button", { name: "Resolve", exact: true }),
  ).toHaveCount(0);
  await expect(
    fridge.getByRole("button", { name: "Reopen", exact: true }),
  ).toBeVisible();

  // Reopen: clean open item, receipts cleared, both actions back.
  await fridge.getByRole("button", { name: "Reopen", exact: true }).click();
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 0" })).toBeVisible();
  await expect(fridge.getByText("Open", { exact: true })).toBeVisible();
  await expect(fridge.getByText(/acknowledged at/)).toHaveCount(0);
  await expect(fridge.getByText(/resolved at/)).toHaveCount(0);
  await expect(
    fridge.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Reopen", exact: true }),
  ).toHaveCount(0);

  // Resolve straight from open: only the resolution receipt exists.
  await fridge.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect(page.getByRole("group", { name: "Open: 1" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(fridge.getByText(/acknowledged at/)).toHaveCount(0);
  await expect(fridge.getByText(/Maya Chen\s+resolved at/)).toBeVisible();
  await expect(
    fridge.getByRole("button", { name: "Reopen", exact: true }),
  ).toBeVisible();

  // Overview counters reflect the same state.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(page.getByRole("group", { name: "Open: 1" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Evening → Morning" }),
  ).toBeVisible();

  // Back to the handoff to add an item mid-shift.
  await page.getByRole("link", { name: "Open handoff" }).click();
  await page.waitForURL((url) => url.pathname === detailPath);
  await expect(
    page.getByRole("heading", { name: "Add an item mid-shift" }),
  ).toBeVisible();

  // Server-side validation keeps the user on the page with an inline error.
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(
    page.getByText("Item title must be at least 2 characters."),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(detailPath);

  await page.getByLabel("Item title").fill("Restock napkins");
  await page
    .getByLabel(/^Details/)
    .fill("Only two packs left in the back room.");
  await page.getByLabel("Priority").selectOption("urgent");
  await page.getByLabel(/^Owner/).selectOption({ label: "Maya Chen" });
  await page.getByLabel(/^Due/).fill("2026-12-31T22:00");
  await page.getByRole("button", { name: "Add item", exact: true }).click();

  const napkins = itemRow(page, "Restock napkins");
  await expect(napkins).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(napkins.getByText("Open", { exact: true })).toBeVisible();
  await expect(napkins.getByText("Urgent", { exact: true })).toBeVisible();
  await expect(napkins.getByText("Maya Chen")).toBeVisible();
  await expect(napkins.getByText(/Due:/)).toBeVisible();
  await expect(
    napkins.getByText("Only two packs left in the back room."),
  ).toBeVisible();
  await expect(
    napkins.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toBeVisible();
  await expect(
    napkins.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();

  // Form clears after a successful add.
  await expect(page.getByLabel("Item title")).toHaveValue("");

  // The new item can be acknowledged right away.
  await napkins
    .getByRole("button", { name: "Acknowledge", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Acknowledged: 1" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 1" })).toBeVisible();
  await expect(napkins.getByText(/Maya Chen\s+acknowledged at/)).toBeVisible();

  // Overview reflects the added and acknowledged item.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("group", { name: "Acknowledged: 1" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 1" })).toBeVisible();
});

test("carried items link back to their origin handoff, and completed handoffs have no item actions", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = uniqueSuffix();

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.origin.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, `Origin Cafe ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  // First handoff: one item will carry forward, one is resolved and stays.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Day → Night");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item 2 title").fill("Pastry case low");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const firstDetailPath = new URL(page.url()).pathname;

  await itemRow(page, "Pastry case low")
    .getByRole("button", { name: "Resolve", exact: true })
    .click();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();

  // Next handoff carries the fridge item forward and adds a fresh one.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Night → Day");
  await page.getByLabel("Item 1 title").fill("Restock napkins");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const secondDetailPath = new URL(page.url()).pathname;
  expect(secondDetailPath).not.toBe(firstDetailPath);

  // Carried copy links back to the handoff it came from.
  const carriedFridge = itemRow(page, "Fridge reading 9°C");
  await expect(carriedFridge.getByText("Open", { exact: true })).toBeVisible();
  const originLink = carriedFridge.getByRole("link", {
    name: /Carried from Handoff #1: Day → Night/,
  });
  await expect(originLink).toBeVisible();
  await expect(originLink).toHaveAttribute("href", firstDetailPath);

  // The resolved item stays behind and the fresh item has no origin link.
  await expect(page.getByRole("group", { name: "Open: 2" })).toBeVisible();
  await expect(
    itemRow(page, "Restock napkins").getByRole("link", {
      name: /Carried from/,
    }),
  ).toHaveCount(0);

  // Following the origin link opens the completed handoff, read-only.
  await originLink.click();
  await page.waitForURL((url) => url.pathname === firstDetailPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Day → Night" }),
  ).toBeVisible();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(
    page.getByText(/This handoff is completed and read-only/),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 0" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Carried forward: 1" }),
  ).toBeVisible();

  const completedFridge = itemRow(page, "Fridge reading 9°C");
  await expect(
    completedFridge.getByText("Carried forward", { exact: true }),
  ).toBeVisible();
  await expect(completedFridge.getByText(/acknowledged at/)).toHaveCount(0);
  const completedPastry = itemRow(page, "Pastry case low");
  await expect(
    completedPastry.getByText("Resolved", { exact: true }),
  ).toBeVisible();
  await expect(
    completedPastry.getByText(/Maya Chen\s+resolved at/),
  ).toBeVisible();

  // No item can be acknowledged, resolved, or reopened here, and no items
  // can be added to a completed handoff.
  await expect(page.getByRole("button", { name: "Acknowledge" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Resolve" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reopen" })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Add an item mid-shift" }),
  ).toHaveCount(0);

  // The active handoff still accepts item actions.
  await page.getByRole("link", { name: "Handoffs", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));
  await page.getByRole("link", { name: "Night → Day", exact: true }).click();
  await page.waitForURL((url) => url.pathname === secondDetailPath);
  const activeFridge = itemRow(page, "Fridge reading 9°C");
  await activeFridge
    .getByRole("button", { name: "Acknowledge", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Acknowledged: 1" }),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Open: 1" }),
  ).toBeVisible();
  await expect(
    activeFridge.getByText(/Maya Chen\s+acknowledged at/),
  ).toBeVisible();
});
