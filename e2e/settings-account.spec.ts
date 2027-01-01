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

async function signIn(
  page: Page,
  email: string,
  password: string,
  expectedUrl: RegExp,
) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(expectedUrl);
}

async function createInviteUrl(page: Page, previousUrl?: string) {
  const input = page.getByLabel("Invite link");
  await page.getByRole("button", { name: "Create invite link" }).click();
  if (previousUrl) {
    await expect
      .poll(async () => input.inputValue(), { timeout: 10_000 })
      .not.toBe(previousUrl);
  }
  await expect(input).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/);
  return input.inputValue();
}

test("settings: owner renames the workspace, rotates and revokes pending invites, while members see read-only details", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const suffix = uniqueSuffix();
  const oldName = `Old Settings Lab ${suffix}`;
  const newName = `New Settings Lab ${suffix}`;

  await signUp(page, {
    name: "Maya Chen",
    email: `maya.settings.${suffix}@example.com`,
  });
  const slug = await createWorkspace(page, oldName);
  const workspaceUrl = `/app/${slug}`;
  await expect(page).toHaveTitle(new RegExp(oldName));

  // Three invite links: one for Sam, two to manage from Settings.
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/team$`));
  const inviteForSam = await createInviteUrl(page);
  // Pending invites are listed newest first: create the rotate target last.
  const inviteToRevoke = await createInviteUrl(page, inviteForSam);
  const inviteToRotate = await createInviteUrl(page, inviteToRevoke);

  // Sam joins through the first link.
  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();
  await samPage.goto(inviteForSam);
  await samPage.waitForURL(/\/sign-in\?next=%2Finvite%2F/);
  await samPage.getByRole("link", { name: "Create an account" }).click();
  await samPage.waitForURL(/\/sign-up\?next=/);
  await samPage.getByLabel("Full name").fill("Sam Rivera");
  await samPage.getByLabel("Work email").fill(`sam.settings.${suffix}@example.com`);
  await samPage.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await samPage.getByLabel("Confirm password").fill(PASSWORD);
  await samPage.getByRole("button", { name: "Create my account" }).click();
  await samPage.waitForURL(/\/invite\/[A-Za-z0-9_-]{43}$/);
  await samPage.getByRole("button", { name: "Accept invite" }).click();
  await samPage.waitForURL(new RegExp(`${workspaceUrl}$`));

  // Owner opens Settings and sees all workspace details.
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/settings$`));
  await expect(
    page.getByRole("heading", { name: "Workspace settings." }),
  ).toBeVisible();

  const details = page.getByRole("region", { name: "Workspace details" });
  await expect(details.getByText(oldName)).toBeVisible();
  await expect(details.getByText(`/app/${slug}`)).toBeVisible();
  await expect(details.getByText("Owner", { exact: true })).toBeVisible();
  await expect(details.getByText("2 members")).toBeVisible();

  // Rename keeps the slug, updates the sidebar/title/details, and logs activity.
  await page.getByLabel("Workspace name").fill(newName);
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Workspace name updated.",
  );
  await expect(page).toHaveTitle(new RegExp(newName));
  await expect(page).not.toHaveTitle(new RegExp(oldName));
  await expect(page.locator("aside").getByText(newName)).toBeVisible();
  await expect(details.getByText(newName)).toBeVisible();
  await expect(details.getByText(`/app/${slug}`)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${workspaceUrl}/settings`);

  await page.reload();
  await expect(page.locator("aside").getByText(newName)).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(newName));

  // Two pending invites remain after Sam accepted the first one.
  const invitesRegion = page.getByRole("region", {
    name: "Pending invite links",
  });
  await expect(invitesRegion.getByText("2 pending")).toBeVisible();
  const pendingRows = invitesRegion.getByRole("listitem").filter({
    hasText: "Invite from Maya Chen",
  });
  await expect(pendingRows).toHaveCount(2);

  // Rotate the newest invite (inviteToRotate).
  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  const firstRow = pendingRows.first();
  await firstRow.getByRole("button", { name: "Rotate" }).click();
  const replacement = firstRow.getByLabel("Replacement invite link");
  await expect(replacement).toBeVisible();
  const rotatedUrl = await replacement.inputValue();
  expect(rotatedUrl).toMatch(/\/invite\/[A-Za-z0-9_-]{43}$/);
  expect(rotatedUrl).not.toBe(inviteToRotate);
  expect(rotatedUrl).not.toBe(inviteToRevoke);
  expect(rotatedUrl).not.toBe(inviteForSam);
  await expect(
    firstRow.getByText("New link ready — copy it now."),
  ).toBeVisible();

  const oldRotateResponse = await guestPage.goto(inviteToRotate);
  expect(oldRotateResponse?.status()).toBe(404);

  // The replacement link is live: signed out it lands on sign-in, preserving
  // the invite as the next destination.
  const newRotateResponse = await guestPage.goto(rotatedUrl);
  expect(newRotateResponse?.status()).toBe(200);
  const rotatedToken = rotatedUrl.split("/invite/")[1];
  await guestPage.waitForURL(
    new RegExp(
      `/sign-in\\?next=${encodeURIComponent(`/invite/${rotatedToken}`)}$`,
    ),
  );
  await expect(
    guestPage.getByRole("heading", { name: "Pick up where you left off." }),
  ).toBeVisible();

  // Revoke the remaining unrotated invite (inviteToRevoke).
  await expect(pendingRows).toHaveCount(2);
  await pendingRows.nth(1).getByRole("button", { name: "Revoke" }).click();
  await expect(pendingRows).toHaveCount(1);
  await expect(invitesRegion.getByText("1 pending")).toBeVisible();

  const revokedResponse = await guestPage.goto(inviteToRevoke);
  expect(revokedResponse?.status()).toBe(404);
  await guestContext.close();

  // Activity records the rename and invite management.
  await page.getByRole("link", { name: "Activity", exact: true }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}/activity$`));
  await expect(
    page.getByText(`renamed the workspace from “${oldName}” to “${newName}”.`),
  ).toBeVisible();
  await expect(
    page.getByText("replaced a pending invite link").first(),
  ).toBeVisible();
  await expect(page.getByText("revoked a pending invite link")).toBeVisible();

  // Member sees details but no rename or invite controls.
  await samPage.getByRole("link", { name: "Settings", exact: true }).click();
  await samPage.waitForURL(new RegExp(`${workspaceUrl}/settings$`));
  await expect(
    samPage.getByRole("heading", { name: "Workspace settings." }),
  ).toBeVisible();
  await expect(samPage.getByText("Member access")).toBeVisible();
  const memberDetails = samPage.getByRole("region", {
    name: "Workspace details",
  });
  await expect(memberDetails.getByText(newName)).toBeVisible();
  await expect(memberDetails.getByText(`/app/${slug}`)).toBeVisible();
  await expect(memberDetails.getByText("2 members")).toBeVisible();
  await expect(
    samPage.getByText(
      "Only workspace owners can rename the workspace or manage invite links.",
    ),
  ).toBeVisible();
  await expect(
    samPage.getByRole("heading", { name: "Rename the workspace" }),
  ).toHaveCount(0);
  await expect(samPage.getByRole("button", { name: "Save name" })).toHaveCount(
    0,
  );
  await expect(
    samPage.getByRole("heading", { name: "Pending invite links" }),
  ).toHaveCount(0);

  await samContext.close();
});

test("account: display name, wrong and correct current password, and sign out of all sessions stay scoped to one user", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const suffix = uniqueSuffix();
  const email = `mira.account.${suffix}@example.com`;
  const otherEmail = `bea.account.${suffix}@example.com`;
  const newPassword = "newrelay1234";

  // Another user with their own session that must never be revoked.
  const beaContext = await browser.newContext();
  const beaPage = await beaContext.newPage();
  await signUp(beaPage, { name: "Bea Lopez", email: otherEmail });
  const beaSlug = await createWorkspace(beaPage, `Bea Account Lab ${suffix}`);
  const beaUrl = `/app/${beaSlug}`;
  await expect(
    beaPage.getByRole("heading", { name: "Welcome, Bea." }),
  ).toBeVisible();

  // Primary user Maya, plus a second session for the same user.
  await signUp(page, { name: "Maya Chen", email });
  const slug = await createWorkspace(page, `Mira Account Lab ${suffix}`);
  const workspaceUrl = `/app/${slug}`;

  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  await signIn(
    secondPage,
    email,
    PASSWORD,
    new RegExp(`${workspaceUrl}$`),
  );
  await expect(
    secondPage.getByRole("heading", { name: "Welcome, Maya." }),
  ).toBeVisible();

  // Open Account from the user menu and change the display name.
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await page.waitForURL(/\/account$/);
  await expect(
    page.getByRole("heading", { name: "Your account." }),
  ).toBeVisible();

  const displayName = page.getByLabel("Display name");
  await expect(displayName).toHaveValue("Maya Chen");
  await displayName.fill("Mira Chen");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Display name updated." }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Back to workspace" }).click();
  await page.waitForURL(new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("heading", { name: "Welcome, Mira." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Account menu" }),
  ).toContainText("Mira Chen");

  // Back to Account: a wrong current password is rejected.
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await page.waitForURL(/\/account$/);

  await page.getByLabel("Current password").fill("wrong-password1");
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  const passwordRegion = page.getByRole("region", { name: "Password" });
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(passwordRegion.getByRole("alert")).toContainText(
    "Your current password is incorrect.",
  );
  await expect(page).toHaveURL(/\/account$/);

  // The correct current password changes it and revokes Maya's other session.
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Password updated. Your other sessions were signed out." }),
  ).toBeVisible();

  await secondPage.goto(workspaceUrl);
  await secondPage.waitForURL(/\/sign-in$/);

  // The current session survives the password change.
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your account." }),
  ).toBeVisible();

  // Sign out, then sign back in with the new password.
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(/\/$/);
  await signIn(page, email, newPassword, new RegExp(`${workspaceUrl}$`));
  await expect(
    page.getByRole("heading", { name: "Welcome, Mira." }),
  ).toBeVisible();

  // Start a fresh second session for Maya with the new password.
  await signIn(
    secondPage,
    email,
    newPassword,
    new RegExp(`${workspaceUrl}$`),
  );
  await expect(
    secondPage.getByRole("heading", { name: "Welcome, Mira." }),
  ).toBeVisible();

  // Sign out of all sessions from Account.
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await page.waitForURL(/\/account$/);
  await page.getByRole("button", { name: "Sign out of all sessions" }).click();
  await page.waitForURL(/\/$/);

  // Every Maya session is gone, including the second browser context.
  await page.goto(workspaceUrl);
  await page.waitForURL(/\/sign-in$/);
  await secondPage.goto(workspaceUrl);
  await secondPage.waitForURL(/\/sign-in$/);

  // Bea's session is untouched.
  await beaPage.reload();
  expect(new URL(beaPage.url()).pathname).toBe(beaUrl);
  await expect(
    beaPage.getByRole("heading", { name: "Welcome, Bea." }),
  ).toBeVisible();

  await secondContext.close();
  await beaContext.close();
});
