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

async function createInviteLink(page: Page) {
  await page.getByRole("button", { name: "Create invite link" }).click();
  const linkInput = page.getByLabel("Invite link");
  await expect(linkInput).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/);
  return linkInput.inputValue();
}

async function acceptInviteAsNewUser(
  sam: Page,
  inviteUrl: string,
  details: { name: string; email: string },
  workspaceName: string,
) {
  await sam.goto(inviteUrl);
  await sam.waitForURL(/\/sign-in\?next=%2Finvite%2F/);
  await sam.getByRole("link", { name: "Create an account" }).click();
  await sam.waitForURL(/\/sign-up\?next=/);
  await sam.getByLabel("Full name").fill(details.name);
  await sam.getByLabel("Work email").fill(details.email);
  await sam.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await sam.getByLabel("Confirm password").fill(PASSWORD);
  await sam.getByRole("button", { name: "Create my account" }).click();
  await sam.waitForURL(/\/invite\/[A-Za-z0-9_-]{43}$/);
  await expect(
    sam.getByRole("heading", { name: `Join ${workspaceName}` }),
  ).toBeVisible();
  await sam.getByRole("button", { name: "Accept invite" }).click();
  await sam.waitForURL(/\/app\/[a-z0-9-]+$/);
}

function itemRow(page: Page, title: string) {
  return page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  });
}

function feedRows(page: Page) {
  return page.getByRole("main").locator("ol > li");
}

function feedRow(page: Page, text: string) {
  return feedRows(page).filter({ hasText: text });
}

test("activity feed records every mutation with actor and links; overview shows recent activity", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const suffix = uniqueSuffix();
  const workspaceName = `Story Cafe ${suffix}`;

  // Owner creates the workspace and invites a teammate.
  await signUp(page, {
    name: "Maya Chen",
    email: `maya.activity.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, workspaceName);
  const workspaceUrl = `/app/${slug}`;

  await page.getByRole("link", { name: "Team", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/team$`));
  const inviteUrl = await createInviteLink(page);

  // Teammate joins through the invite link.
  const samContext = await browser.newContext();
  const sam = await samContext.newPage();
  sam.setDefaultTimeout(20_000);
  await acceptInviteAsNewUser(
    sam,
    inviteUrl,
    { name: "Sam Rivera", email: `sam.activity.${suffix}@example.com` },
    workspaceName,
  );

  // Owner writes handoff #1 with one item.
  await page.goto(`${workspaceUrl}/handoffs/new`);
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Day → Night");
  await page.getByLabel("Item 1 title").fill("Fridge reading 9°C");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const firstDetailPath = new URL(page.url()).pathname;

  // Sam acknowledges, adds an item mid-shift, resolves it, then reopens it.
  await sam.goto(firstDetailPath);
  const fridge = itemRow(sam, "Fridge reading 9°C");
  await fridge
    .getByRole("button", { name: "Acknowledge", exact: true })
    .click();
  await sam.getByRole("group", { name: "Acknowledged: 1" }).waitFor();
  await fridge.getByText(/Sam Rivera\s+acknowledged at/).waitFor();

  await sam.getByLabel("Item title").fill("Restock napkins");
  await sam.getByLabel("Priority").selectOption("high");
  await sam.getByRole("button", { name: "Add item", exact: true }).click();
  const napkins = itemRow(sam, "Restock napkins");
  await napkins.waitFor();
  await sam.getByRole("group", { name: "Open: 1" }).waitFor();

  await napkins
    .getByRole("button", { name: "Resolve", exact: true })
    .click();
  await sam.getByRole("group", { name: "Resolved: 1" }).waitFor();
  await napkins.getByRole("button", { name: "Reopen", exact: true }).click();
  await sam.getByRole("group", { name: "Open: 1" }).waitFor();
  await expect(napkins.getByText(/resolved at/)).toHaveCount(0);

  // Maya writes handoff #2: handoff #1 completes and both unresolved items
  // carry forward.
  await page.goto(`${workspaceUrl}/handoffs/new`);
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Night → Day");
  await page.getByLabel("Item 1 title").fill("Blender blade");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const secondDetailPath = new URL(page.url()).pathname;
  await expect(page.getByRole("group", { name: "Open: 3" })).toBeVisible();

  // Unlock Activity in the sidebar and land on the feed.
  const activityLink = page.getByRole("link", {
    name: "Activity",
    exact: true,
  });
  await expect(activityLink).toBeVisible();
  await activityLink.click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/activity$`));
  await expect(activityLink).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { level: 1, name: "The shift story." }),
  ).toBeVisible();
  await expect(page.getByText("12 events", { exact: true })).toBeVisible();
  await expect(page.getByText("Showing 1–12 of 12")).toBeVisible();
  await expect(feedRows(page)).toHaveCount(12);

  // Every Day 2–4 mutation type appears with actor and correct link target.
  await expect(
    feedRow(page, "Maya Chen created the workspace " + workspaceName + "."),
  ).toHaveCount(1);

  const invitedRow = feedRow(
    page,
    "Maya Chen invited a new member to the team.",
  );
  await expect(invitedRow).toHaveCount(1);
  await expect(invitedRow.getByRole("link", { name: "team" })).toHaveAttribute(
    "href",
    `${workspaceUrl}/team`,
  );

  const joinedRow = feedRow(
    page,
    "Sam Rivera joined the team as a member.",
  );
  await expect(joinedRow).toHaveCount(1);
  await expect(joinedRow.getByRole("link", { name: "team" })).toHaveAttribute(
    "href",
    `${workspaceUrl}/team`,
  );

  const createdHandoffRow = feedRow(
    page,
    "Maya Chen created Handoff #1 “Day → Night” with 1 item.",
  );
  await expect(createdHandoffRow).toHaveCount(1);
  await expect(
    createdHandoffRow.getByRole("link", {
      name: "Handoff #1 “Day → Night”",
      exact: true,
    }),
  ).toHaveAttribute("href", firstDetailPath);

  const acknowledgedRow = feedRow(
    page,
    "Sam Rivera acknowledged “Fridge reading 9°C” in Handoff #1 “Day → Night”.",
  );
  await expect(acknowledgedRow).toHaveCount(1);
  await expect(
    acknowledgedRow.getByRole("link", {
      name: "Handoff #1 “Day → Night”",
      exact: true,
    }),
  ).toHaveAttribute("href", firstDetailPath);

  const addedItemRow = feedRow(
    page,
    "Sam Rivera added “Restock napkins” to Handoff #1 “Day → Night” with high priority.",
  );
  await expect(addedItemRow).toHaveCount(1);
  await expect(
    addedItemRow.getByRole("link", {
      name: "Handoff #1 “Day → Night”",
      exact: true,
    }),
  ).toHaveAttribute("href", firstDetailPath);

  await expect(
    feedRow(
      page,
      "Sam Rivera resolved “Restock napkins” in Handoff #1 “Day → Night”.",
    ),
  ).toHaveCount(1);
  await expect(
    feedRow(
      page,
      "Sam Rivera reopened “Restock napkins” in Handoff #1 “Day → Night”.",
    ),
  ).toHaveCount(1);

  const completedRow = feedRow(
    page,
    "Maya Chen completed Handoff #1 “Day → Night” and carried forward 2 unresolved items into Handoff #2 “Night → Day”.",
  );
  await expect(completedRow).toHaveCount(1);
  await expect(
    completedRow.getByRole("link", {
      name: "Handoff #1 “Day → Night”",
      exact: true,
    }),
  ).toHaveAttribute("href", firstDetailPath);
  await expect(
    completedRow.getByRole("link", {
      name: "Handoff #2 “Night → Day”",
      exact: true,
    }),
  ).toHaveAttribute("href", secondDetailPath);

  const carriedFridgeRow = feedRow(
    page,
    "Maya Chen carried “Fridge reading 9°C” forward from Handoff #1 “Day → Night” into Handoff #2 “Night → Day”.",
  );
  await expect(carriedFridgeRow).toHaveCount(1);
  await expect(
    carriedFridgeRow.getByRole("link", {
      name: "Handoff #1 “Day → Night”",
      exact: true,
    }),
  ).toHaveAttribute("href", firstDetailPath);
  await expect(
    carriedFridgeRow.getByRole("link", {
      name: "Handoff #2 “Night → Day”",
      exact: true,
    }),
  ).toHaveAttribute("href", secondDetailPath);

  await expect(
    feedRow(
      page,
      "Maya Chen carried “Restock napkins” forward from Handoff #1 “Day → Night” into Handoff #2 “Night → Day”.",
    ),
  ).toHaveCount(1);

  const createdSecondRow = feedRow(
    page,
    "Maya Chen created Handoff #2 “Night → Day” with 1 item, carrying forward 2 unresolved items.",
  );
  await expect(createdSecondRow).toHaveCount(1);
  await expect(
    createdSecondRow.getByRole("link", {
      name: "Handoff #2 “Night → Day”",
      exact: true,
    }),
  ).toHaveAttribute("href", secondDetailPath);

  // Timestamps are both relative and absolute (UTC), never raw JSON.
  const newestRow = feedRows(page).first();
  await expect(newestRow.locator("time")).toBeVisible();
  await expect(newestRow.locator("time")).toHaveAttribute(
    "datetime",
    /^\d{4}-\d{2}-\d{2}T/,
  );
  await expect(newestRow.locator("time")).toHaveText(
    /^(just now|\d+[mhd] ago|[A-Z][a-z]{2} \d{1,2}, \d{4})$/,
  );
  await expect(
    newestRow.getByText(/^[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2}\s[AP]M UTC$/),
  ).toBeVisible();

  const feedText = await page.getByRole("main").innerText();
  expect(feedText).not.toContain("{");
  expect(feedText).not.toContain("}");
  expect(feedText).not.toContain("invitationId");
  expect(feedText).not.toContain("previousStatus");
  expect(feedText).not.toContain("carriedItemCount");

  // A feed link navigates to the exact handoff.
  await acknowledgedRow
    .getByRole("link", { name: "Handoff #1 “Day → Night”", exact: true })
    .click();
  await page.waitForURL((url) => url.pathname === firstDetailPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Day → Night" }),
  ).toBeVisible();

  // Overview shows the active handoff plus the five most recent events.
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("heading", { level: 2, name: "Night → Day" }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 3" })).toBeVisible();

  const recent = page.getByRole("region", { name: "Recent activity" });
  await expect(recent).toBeVisible();
  await expect(recent.locator("ol > li")).toHaveCount(5);
  await expect(recent).toContainText("created Handoff #2 “Night → Day”");
  await expect(recent).toContainText("carried");
  await expect(recent).toContainText("completed Handoff #1");
  await expect(recent).toContainText("reopened");

  const viewAll = recent.getByRole("link", { name: /View all/ });
  await expect(viewAll).toHaveAttribute("href", `${workspaceUrl}/activity`);
  await viewAll.click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/activity$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "The shift story." }),
  ).toBeVisible();

  await samContext.close();
});

test("handoffs index lists three handoffs in order and a carried item's chain is navigable", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const suffix = uniqueSuffix();

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.chain.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, `Chain Cafe ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  // Handoff #1: one item stays open, one is resolved and stays behind.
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
  await page.getByRole("group", { name: "Resolved: 1" }).waitFor();

  // Handoff #2: carries the open fridge item forward, plus a fresh item.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Night → Day");
  await page.getByLabel("Item 1 title").fill("Blender blade");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const secondDetailPath = new URL(page.url()).pathname;
  await page.getByRole("group", { name: "Open: 2" }).waitFor();

  // Handoff #3: carries both remaining open items forward.
  await page.getByRole("link", { name: "New handoff", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs/new$`));
  await page.getByLabel("Handoff title").fill("Day → Night again");
  await page.getByLabel("Item 1 title").fill("Final check");
  await page.getByRole("button", { name: "Create handoff" }).click();
  await page.waitForURL(
    new RegExp(`${workspaceUrl}/handoffs/[0-9a-f-]{36}$`),
  );
  const thirdDetailPath = new URL(page.url()).pathname;
  await page.getByRole("group", { name: "Open: 3" }).waitFor();

  // Index: active first, completed newest first, with real counts and creator.
  await page.getByRole("link", { name: "Handoffs", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));
  await expect(page.locator("article h3")).toHaveText([
    "Day → Night again",
    "Night → Day",
    "Day → Night",
  ]);
  const card = (title: string) =>
    page.locator("article").filter({
      has: page.getByRole("heading", { level: 3, name: title, exact: true }),
    });
  await expect(
    card("Day → Night again").getByText("Active", { exact: true }),
  ).toBeVisible();
  await expect(card("Day → Night again").getByText("3 open")).toBeVisible();
  await expect(card("Night → Day").getByText("2 carried")).toBeVisible();
  await expect(card("Night → Day").getByText("Completed", { exact: true })).toBeVisible();
  await expect(card("Day → Night").getByText("1 carried")).toBeVisible();
  await expect(card("Day → Night").getByText("1 resolved")).toBeVisible();
  for (const title of ["Day → Night again", "Night → Day", "Day → Night"]) {
    await expect(card(title).getByText(/Created by/)).toContainText(
      "Maya Chen",
    );
  }
  await expect(page.getByText("2 handoffs", { exact: true })).toBeVisible();

  // Completed #1: read-only, forward link to #2 for the carried item.
  await card("Day → Night")
    .getByRole("link", { name: "Day → Night", exact: true })
    .click();
  await page.waitForURL((url) => url.pathname === firstDetailPath);
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 0" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Resolved: 1" })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Carried forward: 1" }),
  ).toBeVisible();
  const completedPastry = itemRow(page, "Pastry case low");
  await expect(completedPastry.getByText(/Maya Chen\s+resolved at/)).toBeVisible();
  await expect(
    completedPastry.getByRole("link", { name: /Carried into/ }),
  ).toHaveCount(0);

  const firstFridge = itemRow(page, "Fridge reading 9°C");
  const firstForward = firstFridge.getByRole("link", {
    name: "Carried into Handoff #2: Night → Day",
  });
  await expect(firstForward).toBeVisible();
  await expect(firstForward).toHaveAttribute("href", secondDetailPath);
  await expect(
    firstFridge.getByRole("link", { name: /Carried from/ }),
  ).toHaveCount(0);

  // #2: the copy links back to #1 and forward to #3.
  await firstForward.click();
  await page.waitForURL((url) => url.pathname === secondDetailPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Night → Day" }),
  ).toBeVisible();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Carried forward: 2" }),
  ).toBeVisible();

  const secondFridge = itemRow(page, "Fridge reading 9°C");
  await expect(
    secondFridge.getByRole("link", {
      name: "Carried from Handoff #1: Day → Night",
    }),
  ).toHaveAttribute("href", firstDetailPath);
  const secondForward = secondFridge.getByRole("link", {
    name: "Carried into Handoff #3: Day → Night again",
  });
  await expect(secondForward).toHaveAttribute("href", thirdDetailPath);
  await expect(
    itemRow(page, "Blender blade").getByRole("link", {
      name: "Carried into Handoff #3: Day → Night again",
    }),
  ).toHaveAttribute("href", thirdDetailPath);

  // #3: the active copy links back to #2 and is actionable again.
  await secondForward.click();
  await page.waitForURL((url) => url.pathname === thirdDetailPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Day → Night again" }),
  ).toBeVisible();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Open: 3" })).toBeVisible();
  const thirdFridge = itemRow(page, "Fridge reading 9°C");
  await expect(
    thirdFridge.getByRole("link", {
      name: "Carried from Handoff #2: Night → Day",
    }),
  ).toHaveAttribute("href", secondDetailPath);
  await expect(
    thirdFridge.getByRole("link", { name: /Carried into/ }),
  ).toHaveCount(0);
  await expect(
    thirdFridge.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toBeVisible();
  await expect(
    thirdFridge.getByRole("button", { name: "Resolve", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Add an item mid-shift" }),
  ).toBeVisible();
});
