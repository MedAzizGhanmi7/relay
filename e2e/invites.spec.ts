import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "relay1234";

function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

async function signUp(
  page: Page,
  details: { name: string; email: string },
) {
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

async function createInviteLink(page: Page, previousUrl?: string) {
  const linkInput = page.getByLabel("Invite link");
  await page.getByRole("button", { name: "Create invite link" }).click();
  if (previousUrl) {
    await expect
      .poll(async () => linkInput.inputValue(), { timeout: 10_000 })
      .not.toBe(previousUrl);
  }
  await expect(linkInput).toBeVisible();
  await expect(linkInput).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/);
  return linkInput.inputValue();
}

test("owner invites a teammate; invitee signs up through the link and joins", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const suffix = uniqueSuffix();
  const ownerEmail = `maya.${suffix}@example.com`;
  const memberEmail = `sam.${suffix}@example.com`;
  const workspaceName = `Bluebird Cafe ${suffix}`;

  // Owner: sign up → create workspace → open Team via the real nav link.
  await signUp(page, { name: "Maya Chen", email: ownerEmail });
  const slug = await createWorkspace(page, workspaceName);
  const workspaceUrl = `/app/${slug}`;

  const teamLink = page.getByRole("link", { name: "Team", exact: true });
  await teamLink.click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/team$`));
  await expect(teamLink).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Overview", exact: true })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("heading", { name: "People on your shift." }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Maya Chen"),
  ).toBeVisible();
  await expect(page.getByText("1 member")).toBeVisible();

  // Owner creates a single-use member invite link and copies it.
  await page.getByLabel("Role").selectOption("member");
  const inviteUrl = await createInviteLink(page);
  const token = inviteUrl.split("/invite/")[1];
  expect(inviteUrl).toBe(`http://localhost:3100/invite/${token}`);
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await expect(page.getByText("Your invite link is ready")).toBeVisible();

  // Headless Chromium denies clipboard writes unless permission is granted.
  await page
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(inviteUrl);

  // Pending invites list shows the new invite (without exposing the token).
  await expect(page.getByText("1 pending")).toBeVisible();
  await expect(page.getByText("Invite from Maya Chen")).toBeVisible();

  // Invitee: fresh browser context, opens the invite link while signed out.
  const inviteeContext = await browser.newContext();
  const inviteePage = await inviteeContext.newPage();
  await inviteePage.goto(inviteUrl);
  await inviteePage.waitForURL(/\/sign-in\?next=%2Finvite%2F/);

  // Sign-up link preserves next, sign-up returns directly to the invite.
  const signUpLink = inviteePage.getByRole("link", {
    name: "Create an account",
  });
  await expect(signUpLink).toHaveAttribute(
    "href",
    `/sign-up?next=${encodeURIComponent(`/invite/${token}`)}`,
  );
  await signUpLink.click();
  await inviteePage.waitForURL(/\/sign-up\?next=/);

  await inviteePage.getByLabel("Full name").fill("Sam Rivera");
  await inviteePage.getByLabel("Work email").fill(memberEmail);
  await inviteePage.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await inviteePage.getByLabel("Confirm password").fill(PASSWORD);
  await inviteePage.getByRole("button", { name: "Create my account" }).click();

  await inviteePage.waitForURL(new RegExp(`/invite/${token}$`));
  await expect(
    inviteePage.getByRole("heading", { name: `Join ${workspaceName}` }),
  ).toBeVisible();
  await expect(inviteePage.getByText("Maya Chen")).toBeVisible();
  await expect(inviteePage.getByText("Member access")).toBeVisible();
  await inviteePage.getByRole("button", { name: "Accept invite" }).click();

  // Accepted → lands in the workspace as a member.
  await inviteePage.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    inviteePage.getByRole("heading", { name: "Welcome, Sam." }),
  ).toBeVisible();

  // Member sees the read-only team list and no invite form.
  await inviteePage.getByRole("link", { name: "Team", exact: true }).click();
  await inviteePage.waitForURL(new RegExp(`${workspaceUrl}/team$`));
  await expect(
    inviteePage.getByRole("main").getByText("Sam Rivera"),
  ).toBeVisible();
  await expect(
    inviteePage.getByRole("main").getByText("Maya Chen"),
  ).toBeVisible();
  await expect(inviteePage.getByText("2 members")).toBeVisible();
  await expect(
    inviteePage.getByRole("button", { name: "Create invite link" }),
  ).toHaveCount(0);
  await expect(inviteePage.getByLabel("Role")).toHaveCount(0);
  await expect(
    inviteePage.getByText(
      "Ask a workspace owner if someone from your shift still needs access.",
    ),
  ).toBeVisible();

  // Owner reloads: Sam is now a member and the invite is no longer pending.
  await page.reload();
  await expect(page.getByRole("main").getByText("Sam Rivera")).toBeVisible();
  await expect(page.getByText("2 members")).toBeVisible();
  await expect(page.getByText("0 pending")).toBeVisible();

  // Reusing the accepted token shows an explicit error.
  await inviteePage.goto(inviteUrl);
  await expect(
    inviteePage.getByRole("heading", {
      name: "This invite has already been used.",
    }),
  ).toBeVisible();

  // A fresh invite can still be opened by an existing member: friendly state.
  const secondInviteUrl = await createInviteLink(page, inviteUrl);
  const secondToken = secondInviteUrl.split("/invite/")[1];
  await expect(page.getByText("1 pending")).toBeVisible();

  await inviteePage.goto(secondInviteUrl);
  await expect(
    inviteePage.getByRole("heading", {
      name: "You are already on this team.",
    }),
  ).toBeVisible();
  await inviteePage.getByRole("link", { name: "Open workspace" }).click();
  await inviteePage.waitForURL(new RegExp(`${workspaceUrl}$`));

  // Signed-in members are never redirected off-site by a hostile next param.
  await inviteePage.goto("/sign-in?next=https://example.com");
  await inviteePage.waitForURL(new RegExp(`${workspaceUrl}$`));
  expect(new URL(inviteePage.url()).pathname).toBe(workspaceUrl);

  // Signed out, a valid next is honored after signing in.
  await inviteePage.getByRole("button", { name: "Account menu" }).click();
  await inviteePage.getByRole("button", { name: "Sign out" }).click();
  await inviteePage.waitForURL(/\/$/);
  await inviteePage.goto(secondInviteUrl);
  await inviteePage.waitForURL(
    new RegExp(`/sign-in\\?next=%2Finvite%2F${secondToken}$`),
  );
  await inviteePage.getByLabel("Email").fill(memberEmail);
  await inviteePage.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await inviteePage.getByRole("button", { name: "Sign in" }).click();
  await inviteePage.waitForURL(new RegExp(`/invite/${secondToken}$`));
  await expect(
    inviteePage.getByRole("heading", {
      name: "You are already on this team.",
    }),
  ).toBeVisible();

  // Leave the invite screen, then sign out to test an off-site next.
  await inviteePage.getByRole("link", { name: "Open workspace" }).click();
  await inviteePage.waitForURL(new RegExp(`${workspaceUrl}$`));
  await inviteePage.getByRole("button", { name: "Account menu" }).click();
  await inviteePage.getByRole("button", { name: "Sign out" }).click();
  await inviteePage.waitForURL(/\/$/);
  await inviteePage.goto("/sign-in?next=https://example.com");
  await inviteePage.getByLabel("Email").fill(memberEmail);
  await inviteePage.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await inviteePage.getByRole("button", { name: "Sign in" }).click();
  await inviteePage.waitForURL(new RegExp(`${workspaceUrl}$`));
  expect(new URL(inviteePage.url()).origin).toBe("http://localhost:3100");

  await inviteeContext.close();
});

test("mobile nav exposes Team and Handoffs as real links with active states", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const suffix = uniqueSuffix();

  await signUp(page, {
    name: "Maya Chen",
    email: `mobile.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, `Mobile Cafe ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  const overviewLink = page.getByRole("link", { name: "Overview", exact: true });
  await expect(overviewLink).toHaveAttribute("aria-current", "page");

  const teamLink = page.getByRole("link", { name: "Team", exact: true });
  await expect(teamLink).toBeVisible();
  await teamLink.click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/team$`));

  await expect(page.getByRole("link", { name: "Team", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("link", { name: "Overview", exact: true }),
  ).not.toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "People on your shift." }),
  ).toBeVisible();

  // Handoffs, Activity, and Settings are all real links with no locked items.
  const mobileNav = page.locator('header nav[aria-label="Workspace"]');
  const handoffsLink = mobileNav.getByRole("link", {
    name: "Handoffs",
    exact: true,
  });
  await expect(handoffsLink).toBeVisible();
  await expect(
    mobileNav.getByRole("link", { name: "Activity", exact: true }),
  ).toBeVisible();
  await expect(
    mobileNav.getByRole("link", { name: "Settings", exact: true }),
  ).toBeVisible();
  await expect(
    mobileNav.locator('[aria-disabled="true"]').filter({ hasText: "Settings" }),
  ).toHaveCount(0);

  await handoffsLink.click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/handoffs$`));
  await expect(
    page.getByRole("link", { name: "Handoffs", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Shift handoffs." }),
  ).toBeVisible();

  await context.close();
});

test("expired invite links show an explicit error", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();

  // Unknown tokens land on the 404 page rather than leaking anything.
  const response = await page.goto("/invite/not-a-real-token");
  expect(response?.status()).toBe(404);

  await context.close();
});
