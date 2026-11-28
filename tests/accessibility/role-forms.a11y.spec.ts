
import AxeBuilder from "@axe-core/playwright";
import {
    expect,
    test,
    type Locator,
    type Page,
    type TestInfo,
} from "@playwright/test";

const locales = [
  {
    code: "en",
    direction: "ltr",
    closeLabel: "Close",
  },
  {
    code: "fa",
    direction: "rtl",
    closeLabel: "بستن",
  },
] as const;

const mockUser = {
  id: 1,
  firstName: "Sara",
  lastName: "Yousefi",
  email: "sara@example.com",
  age: 30,
  role: "admin",
  roles: [],
  permissions: [
    "roles.view",
    "roles.create",
    "roles.edit",
    "roles.delete",
  ],
  status: "active",
};

const mockRole = {
  id: "role-1",
  name: "Content Editor",
  slug: "content-editor",
  description: "Manage content and application data",
  isSystem: false,
};

const axeTags = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22a",
  "wcag22aa",
];

async function mockDashboardApi(page: Page) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();

    if (
      method === "GET" &&
      pathname.endsWith("/auth/me")
    ) {
      return route.fulfill({
        status: 200,
        json: {
          user: mockUser,
          mustChangeCredentials: false,
        },
      });
    }

    if (
      method === "GET" &&
      pathname.endsWith("/roles")
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: [mockRole],
        },
      });
    }

    // Isolate other requests from the real mock database.
    if (method === "GET") {
      return route.fulfill({
        status: 200,
        json: {
          data: [],
        },
      });
    }

    return route.fulfill({
      status: 200,
      json: {
        data: mockRole,
      },
    });
  });
}

async function expectAccessibleField(
  form: Locator,
  selector: string,
) {
  const field = form.locator(selector);

  await expect(field).toBeVisible();
  await expect(field).toHaveAccessibleName(/.+/);

  const fieldId = await field.getAttribute("id");

  expect(fieldId).toBeTruthy();

  await expect(
    form.locator(`label[for="${fieldId}"]`),
  ).toBeVisible();

  return field;
}

async function expectNoRoleFormA11yViolations(
  page: Page,
  locale: string,
  formType: string,
  testInfo: TestInfo,
) {
  const results = await new AxeBuilder({ page })
    .withTags(axeTags)
    .include("form")
    .analyze();

  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => ({
      target: node.target,
      html: node.html,
      failureSummary: node.failureSummary,
    })),
  }));

  await testInfo.attach(`axe-${formType}-${locale}.json`, {
    body: JSON.stringify(
      {
        locale,
        formType,
        url: page.url(),
        violationCount: violations.length,
        violations,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });

  console.log(
    `\n[A11y ${formType} - ${locale}] ` +
      `${violations.length} violations found`,
  );

  expect(
    violations,
    `${formType} accessibility violations in ${locale}`,
  ).toEqual([]);
}

async function expectInvalidFocusAndKeyboardOrder(
  page: Page,
  form: Locator,
  firstField: Locator,
  followingFields: Locator[],
) {
  const submitButton = form.locator('button[type="submit"]');

  // Force the first field into an invalid state.
  await firstField.fill("");

  await submitButton.click();

  // RHF should focus the first invalid field.
  await expect(firstField).toBeFocused();

  await expect(firstField).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  // The field must reference its visible error message.
  const describedBy = await firstField.getAttribute(
    "aria-describedby",
  );

  expect(describedBy).toBeTruthy();

  const describedByIds = describedBy!.split(/\s+/);

  expect(describedByIds.length).toBeGreaterThan(0);

  for (const errorId of describedByIds) {
    await expect(
      form.locator(`[id="${errorId}"]`),
    ).toBeVisible();
  }

  // Verify forward keyboard navigation.
  for (const field of followingFields) {
    await page.keyboard.press("Tab");
    await expect(field).toBeFocused();
  }

  await page.keyboard.press("Tab");
  await expect(submitButton).toBeFocused();

  // Verify reverse keyboard navigation.
  await page.keyboard.press("Shift+Tab");

  await expect(
    followingFields[followingFields.length - 1],
  ).toBeFocused();
}

for (const locale of locales) {
  test(
    `Create role form accessibility - ${locale.code}`,
    async ({ page }, testInfo) => {
      await mockDashboardApi(page);

      await page.goto(`/${locale.code}/roles`);

      await expect(page.locator("html")).toHaveAttribute(
        "lang",
        locale.code,
      );

      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        locale.direction,
      );

      await expect(page.getByRole("main")).toBeVisible();

      // Open the create-role dialog.
      const createButton = page.locator(
        "button:has(svg.lucide-plus)",
      ).first();

      await expect(createButton).toBeVisible();
      await createButton.click();

      const dialog = page.getByRole("dialog");

      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(/.+/);
      await expect(dialog).toHaveAccessibleDescription(/.+/);

      // Verify the custom close button is localized.
      const closeButton = dialog.getByRole("button", {
        name: locale.closeLabel,
      });

      await expect(closeButton).toBeVisible();
      await expect(closeButton).toHaveAttribute(
        "aria-label",
        locale.closeLabel,
      );

      const form = dialog.locator("form");

      await expect(form).toBeVisible();

      // Verify labels and accessible names.
      const nameField = await expectAccessibleField(
        form,
        'input[name="name"]',
      );

      const slugField = await expectAccessibleField(
        form,
        'input[name="slug"]',
      );

      const descriptionField = await expectAccessibleField(
        form,
        'textarea[name="description"]',
      );

      // Scan the form before introducing validation errors.
      await expectNoRoleFormA11yViolations(
        page,
        locale.code,
        "create-role",
        testInfo,
      );

      // Verify validation, error association and keyboard order.
      await expectInvalidFocusAndKeyboardOrder(
        page,
        form,
        nameField,
        [slugField, descriptionField],
      );

      // Verify the dialog can be closed.
      await closeButton.click();

      await expect(dialog).toBeHidden();
    },
  );

  test(
    `Edit role form accessibility - ${locale.code}`,
    async ({ page }, testInfo) => {
      await mockDashboardApi(page);

      await page.goto(`/${locale.code}/roles`);

      await expect(page.locator("html")).toHaveAttribute(
        "lang",
        locale.code,
      );

      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        locale.direction,
      );

      await expect(page.getByRole("main")).toBeVisible();

      // Locate the custom role in the roles table.
      const roleLink = page.getByRole("link", {
        name: "Content Editor",
        exact: true,
      });

      await expect(roleLink).toBeVisible();

      const roleRow = roleLink.locator("xpath=ancestor::tr");

      // Open the role actions menu.
      const actionTrigger = roleRow.getByRole("button").last();

      await expect(actionTrigger).toBeVisible();
      await actionTrigger.click();

      // Open the edit dialog.
      const editAction = page
        .getByRole("menuitem")
        .filter({ hasText: /edit|ویرایش/i });

      await expect(editAction).toBeVisible();
      await editAction.click();

      const dialog = page.getByRole("dialog");

      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(/.+/);
      await expect(dialog).toHaveAccessibleDescription(/.+/);

      // Verify the custom close button is localized.
      const closeButton = dialog.getByRole("button", {
        name: locale.closeLabel,
      });

      await expect(closeButton).toBeVisible();
      await expect(closeButton).toHaveAttribute(
        "aria-label",
        locale.closeLabel,
      );

      const form = dialog.locator("form");

      await expect(form).toBeVisible();

      // Verify editable and read-only fields.
      const nameField = await expectAccessibleField(
        form,
        'input[name="name"]',
      );

      const slugField = await expectAccessibleField(
        form,
        "input[readonly]",
      );

      await expect(slugField).toHaveAttribute("readonly", "");

      const descriptionField = await expectAccessibleField(
        form,
        'textarea[name="description"]',
      );

      // Scan the form before introducing validation errors.
      await expectNoRoleFormA11yViolations(
        page,
        locale.code,
        "edit-role",
        testInfo,
      );

      // Verify validation, error association and keyboard order.
      await expectInvalidFocusAndKeyboardOrder(
        page,
        form,
        nameField,
        [slugField, descriptionField],
      );

      // Verify the dialog can be closed.
      await closeButton.click();

      await expect(dialog).toBeHidden();
    },
  );
}
