import { expect, test } from "@playwright/test";

function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

test("landing page renders the product story", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: /The shift ends\./ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Start your workspace" }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "A handoff with receipts." }),
  ).toBeVisible();
});

test("sign up, create workspace, sign out, sign in, and tenant gate", async ({
  page,
  browser,
}) => {
  const suffix = uniqueSuffix();
  const email = `maya.${suffix}@example.com`;
  const password = "relay1234";
  const workspaceName = `Bluebird Cafe ${suffix}`;
  const expectedSlugStart = "bluebird-cafe-";

  // Landing → sign-up
  await page.goto("/");
  await page.getByRole("link", { name: "Start your workspace" }).first().click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(
    page.getByRole("heading", { name: "Start handing off cleanly." }),
  ).toBeVisible();

  // Server-side validation feedback for mismatched passwords
  await page.getByLabel("Full name").fill("Maya Chen");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill("relay12345");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-up$/);

  // Fix and submit
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create my account" }).click();
  await page.waitForURL(/\/onboarding$/);
  await expect(page.getByText("Welcome, Maya")).toBeVisible();

  // Create workspace
  await page.getByLabel("Workspace name").fill(workspaceName);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.waitForURL(new RegExp(`/app/${expectedSlugStart}`));
  const workspaceUrl = page.url();
  expect(workspaceUrl).toMatch(
    /\/app\/bluebird-cafe-[a-z0-9]+-[a-z2-9]{6}$/,
  );

  // Dashboard empty state + workspace details
  await expect(
    page.getByRole("heading", { name: "Welcome, Maya." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your handoff board is clear." }),
  ).toBeVisible();
  await expect(page.getByText(workspaceName).first()).toBeVisible();
  await expect(page.getByText("2 of 4")).toBeVisible();

  // Already-onboarded users are sent from /onboarding to their workspace
  await page.goto("/onboarding");
  await expect(page).toHaveURL(workspaceUrl);

  // Unknown workspace slug → 404 for a signed-in user
  const missingResponse = await page.goto("/app/this-workspace-does-not-exist");
  expect(missingResponse?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "This page is not on your shift." }),
  ).toBeVisible();

  // Sign out from the account menu in the sidebar
  await page.goto(workspaceUrl);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/$/);

  // Anonymous access to the workspace redirects to sign-in
  const anonymousContext = await browser.newContext();
  const anonymousPage = await anonymousContext.newPage();
  await anonymousPage.goto(workspaceUrl);
  await anonymousPage.waitForURL(/\/sign-in$/);
  await anonymousContext.close();

  // Wrong password → friendly error
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();

  // Correct password → lands on existing workspace
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(workspaceUrl);
  await expect(
    page.getByRole("heading", { name: "Welcome, Maya." }),
  ).toBeVisible();

  // Signed-in users are redirected away from auth screens
  await page.goto("/sign-in");
  await expect(page).toHaveURL(workspaceUrl);
  await page.goto("/sign-up");
  await expect(page).toHaveURL(workspaceUrl);
});

test("duplicate email sign-up is rejected with a helpful message", async ({
  page,
}) => {
  const suffix = uniqueSuffix();
  const email = `dup.${suffix}@example.com`;
  const password = "relay1234";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goto("/sign-up");
    await page.getByLabel("Full name").fill("Sam Rivera");
    await page.getByLabel("Work email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create my account" }).click();

    if (attempt === 0) {
      await page.waitForURL(/\/onboarding$/);
      // Second attempt happens as a signed-out visitor in a new tab.
      await page.context().clearCookies();
    } else {
      await expect(
        page.getByText(
          "An account with this email already exists. Try signing in instead.",
        ),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/sign-up$/);
    }
  }
});
