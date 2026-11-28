import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const locales = [
  {
    code: "en",
    direction: "ltr",
    username: "Username",
    password: "Password",
    submit: "Login",
  },
  {
    code: "fa",
    direction: "rtl",
    username: "نام کاربری",
    password: "رمز عبور",
    submit: "ورود",
  },
] as const;

for (const locale of locales) {
  test(`Login accessibility baseline - ${locale.code}`, async ({
    page,
  }, testInfo) => {
    await page.goto(`/${locale.code}/login`);

    // Verify document language and direction.
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      locale.code,
    );

    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      locale.direction,
    );

    // Verify the main landmark.
    await expect(page.getByRole("main")).toBeVisible();

    // Verify form controls have accessible labels.
    await expect(page.getByLabel(locale.username)).toBeVisible();

    await expect(page.getByLabel(locale.password)).toBeVisible();

    // Verify the submit button has an accessible name.
    await expect(
      page.getByRole("button", {
        name: locale.submit,
      }),
    ).toBeVisible();

    // Run the initial WCAG accessibility scan.
    const results = await new AxeBuilder({ page })
      .withTags([
        "wcag2a",
        "wcag2aa",
        "wcag21a",
        "wcag21aa",
        "wcag22a",
        "wcag22aa",
      ])
      .analyze();

    const violations = results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      description: violation.description,
      nodes: violation.nodes.map((node) => ({
        target: node.target,
        html: node.html,
        failureSummary: node.failureSummary,
      })),
    }));

    // Store the full baseline report as a Playwright test attachment.
    await testInfo.attach(
      `axe-${locale.code}-baseline.json`,
      {
        body: JSON.stringify(
          {
            locale: locale.code,
            direction: locale.direction,
            url: page.url(),
            violationCount: violations.length,
            violations,
          },
          null,
          2,
        ),
        contentType: "application/json",
      },
    );

    // Print a readable summary in the terminal.
    console.log(
      `\n[A11y Baseline - ${locale.code}] ` +
        `${violations.length} violations found`,
    );

    for (const violation of violations) {
      console.log(
        `- ${violation.id} | ${violation.impact} | ${violation.help}`,
      );

      for (const node of violation.nodes) {
        console.log(`  Target: ${node.target.join(", ")}`);
      }
    }
  });
}