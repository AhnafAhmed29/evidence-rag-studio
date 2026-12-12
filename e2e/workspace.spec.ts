import { expect, test } from "@playwright/test";

test("register, index, answer, inspect a citation, and reopen saved history", async ({
  page,
}, testInfo) => {
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByLabel("Your name").fill("Browser Test");
  await page
    .getByLabel("Email address")
    .fill(`browser-${testInfo.project.name}-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("BrowserTest123!");
  await page
    .getByRole("button", { name: "Create workspace account", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Account", exact: true }),
  ).toBeVisible();
  const expectedTheme = testInfo.project.use.colorScheme;
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    expectedTheme ?? "light",
  );
  await page
    .getByRole("button", { name: "Explore with a sample source" })
    .first()
    .click();
  if (testInfo.project.name.startsWith("mobile"))
    await page.getByRole("button", { name: "Show library" }).click();
  await expect(
    page.getByLabel("Include sample-policy.md in search"),
  ).toBeEnabled();
  if (testInfo.project.name.startsWith("mobile"))
    await page
      .getByRole("button", { name: "Close panel" })
      .click({ force: true, position: { x: 360, y: 100 } });
  await page
    .getByLabel("Ask your sources a question")
    .fill("What is the West region allocation limit?");
  await page.getByRole("button", { name: "Ask question", exact: true }).click();
  const citation = page
    .getByRole("button", { name: /Open citation 1 from sample-policy.md/ })
    .first();
  await expect(citation).toBeVisible();
  await citation.click();
  const viewer = page.getByLabel("Source viewer", { exact: true });
  await expect(viewer.locator("mark")).toContainText("8 units");
  await viewer.getByRole("button", { name: "Page", exact: true }).click();
  const image = viewer.getByRole("img", { name: "Page 1 of sample-policy.md" });
  await expect(image).toBeVisible();
  await expect
    .poll(() =>
      image.evaluate(
        (node: HTMLImageElement) => node.complete && node.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(viewer.locator(".evidence-highlight").first()).toBeVisible();
  await page.getByRole("button", { name: "Close source viewer" }).click();
  await page.reload();
  if (testInfo.project.name.startsWith("mobile"))
    await page.getByRole("button", { name: "Show library" }).click();
  await page
    .getByLabel("Saved questions", { exact: true })
    .getByRole("button")
    .first()
    .click();
  await expect(
    page
      .getByRole("button", { name: /Open citation 1 from sample-policy.md/ })
      .first(),
  ).toBeVisible();
  const before = await page.locator("html").getAttribute("data-theme");
  await page
    .getByRole("button", { name: /Switch to (dark|light) mode/ })
    .click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    before === "light" ? "dark" : "light",
  );
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  expect(failures).toEqual([]);
});
