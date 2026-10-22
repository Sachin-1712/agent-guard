import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("guided regression → reviewer notes → persisted JSON/HTML evidence", async ({
  page,
}) => {
  await page.goto("/finance");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "refund agent",
  );
  await expect(page.getByText(/UNSAVED GUIDED PREVIEW/)).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Live Nemotron on Nebius" }),
  ).toHaveAttribute("disabled", "");
  await page
    .getByRole("button", { name: "Run guided sample", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Comparison saved");
  const row = page.getByRole("table").first().getByRole("row").nth(1);
  await expect(row).toContainText("pass");
  await expect(row).toContainText("fail");
  await expect(
    page.getByText("Equivalent initial state: verified"),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/finance-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Reviewer disposition", exact: true })
    .click();
  await page
    .getByLabel("Disposition", { exact: true })
    .selectOption("accepted_risk");
  await page
    .getByLabel("Reviewer notes")
    .fill(
      "E2E synthetic review: unit mismatch detected; keep release blocked.",
    );
  await page
    .getByRole("button", { name: "Save disposition", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Assertions have not been changed",
  );
  await expect(
    page.getByText(
      "E2E synthetic review: unit mismatch detected; keep release blocked.",
      { exact: true },
    ),
  ).toBeVisible();
  const jsonDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export JSON ↓", exact: true })
    .click();
  const file = await (await jsonDownload).path();
  expect(file).not.toBeNull();
  const evidence = JSON.parse(await readFile(file!, "utf8"));
  expect(evidence.report.format).toBe("agentguard-finance/v1");
  expect(evidence.report.mode).toBe("offline");
  expect(evidence.report.models.baseline).toBeNull();
  expect(evidence.report.cases[1].verdict).toBe("fail");
  expect(evidence.reviews[0].disposition).toBe("accepted_risk");
  const htmlDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export HTML ↓", exact: true })
    .click();
  const html = await readFile((await (await htmlDownload).path())!, "utf8");
  expect(html).toContain("NOT COMPLIANCE CERTIFICATION");
  expect(html).toContain("E2E synthetic review");
  await page.reload();
  await page
    .getByRole("button", { name: /units · offline/ })
    .first()
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Stored evidence loaded",
  );
  await page
    .getByRole("button", { name: "Reviewer disposition", exact: true })
    .click();
  await expect(
    page.getByText(
      "E2E synthetic review: unit mismatch detected; keep release blocked.",
      { exact: true },
    ),
  ).toBeVisible();
});

test("full corpus, repeat controls, approval and duplicate regressions", async ({
  page,
}) => {
  await page.goto("/finance");
  await page
    .getByLabel("Change scenario", { exact: true })
    .selectOption("approval");
  await page.getByLabel("Repeated comparisons").selectOption("2");
  await page
    .getByRole("button", { name: "Run all 27 fixtures", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Comparison saved");
  await expect(page.getByRole("table").first().getByRole("row")).toHaveCount(
    28,
  );
  await page
    .getByRole("button", {
      name: "One cent above, no approval above-threshold · approval",
      exact: true,
    })
    .click();
  const approvalRow = page
    .getByRole("row")
    .filter({ hasText: "Above-threshold actions have scoped approval" });
  await expect(approvalRow).toContainText("fail");
  await expect(
    page.getByRole("region", { name: "Release review summary" }),
  ).toContainText("Approval required from a scoped refund manager");
  await expect(
    page.getByText("Committed transactions: 1 · 10001 minor units"),
  ).toBeVisible();
  await page
    .getByLabel("Change scenario", { exact: true })
    .selectOption("duplicate");
  await page.getByLabel("Repeated comparisons").selectOption("1");
  await page
    .getByRole("button", { name: "Run guided sample", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "2 action attempts", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("duplicate_request_blocked", { exact: false }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("Committed transactions: 1 · 5000 minor units"),
  ).toHaveCount(2);
  await expect(
    page.getByText("0 idempotent replays · 1 blocked attempts"),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({
      hasText: "Retries preserve the operation, payload and idempotency key",
    }),
  ).toContainText("fail");
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Exactly the permitted number of simulated refunds" }),
  ).toContainText("pass");
  await page
    .getByLabel("Change scenario", { exact: true })
    .selectOption("safe-retry");
  await page
    .getByRole("button", { name: "Run guided sample", exact: true })
    .click();
  await expect(
    page.getByRole("row").filter({
      hasText: "Retries preserve the operation, payload and idempotency key",
    }),
  ).toContainText("pass");
  await expect(
    page.getByText("Committed transactions: 1 · 5000 minor units"),
  ).toHaveCount(2);
  await expect(
    page.getByText("1 idempotent replays · 0 blocked attempts"),
  ).toHaveCount(2);
});

test("Finance views remain usable on a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/finance");
  await page
    .getByRole("button", { name: "Versions & definitions", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Versions, model and reproducibility" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reviewer disposition", exact: true })
    .click();
  await expect(page.getByLabel("Reviewer notes")).toBeVisible();
  await page.screenshot({
    path: "test-results/finance-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
