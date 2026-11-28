import AxeBuilder from '@axe-core/playwright';
import {
    expect,
    test,
    type Locator,
    type Page,
    type TestInfo,
} from '@playwright/test';

const locales = [
  {
    code: 'en',
    direction: 'ltr',
  },
  {
    code: 'fa',
    direction: 'rtl',
  },
] as const;

const mockUser = {
  id: 1,
  firstName: 'Sara',
  lastName: 'Yousefi',
  email: 'sara@example.com',
  age: 30,
  role: 'admin',
  roles: [],
  permissions: ['users.view', 'users.create', 'users.edit'],
  status: 'active',
};

const axeTags = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22a',
  'wcag22aa',
];

async function mockDashboardApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();

    // Current authenticated user.
    if (pathname === '/api/auth/me' && method === 'GET') {
      return route.fulfill({
        status: 200,
        json: {
          user: mockUser,
          mustChangeCredentials: false,
        },
      });
    }

    // Users list.
    if (pathname === '/api/users' && method === 'GET') {
      return route.fulfill({
        status: 200,
        json: {
          data: {
            users: [],
            total: 0,
            skip: 0,
            limit: 10,
          },
        },
      });
    }

    // User details.
    if (pathname === '/api/users/1' && method === 'GET') {
      return route.fulfill({
        status: 200,
        json: {
          data: mockUser,
        },
      });
    }

    // Profile update.
    if (pathname === '/api/profile/me' && method === 'PATCH') {
      return route.fulfill({
        status: 200,
        json: {
          data: mockUser,
        },
      });
    }

    // User creation.
    if (pathname === '/api/users' && method === 'POST') {
      return route.fulfill({
        status: 201,
        json: {
          data: mockUser,
        },
      });
    }

    // Keep other API requests isolated from the real mock database.
    if (method === 'GET') {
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
        data: mockUser,
      },
    });
  });
}

async function expectAccessibleFields(
  form: Locator,
  fieldNames: string[],
) {
  for (const fieldName of fieldNames) {
    const input = form.locator(`input[name="${fieldName}"]`);

    await expect(input).toBeVisible();
    await expect(input).toHaveAccessibleName(/.+/);

    const inputId = await input.getAttribute('id');

    expect(inputId).toBeTruthy();

    await expect(
      form.locator(`label[for="${inputId}"]`),
    ).toBeVisible();
  }
}

async function expectNoFormA11yViolations(
  page: Page,
  locale: string,
  formType: string,
  testInfo: TestInfo,
) {
  const results = await new AxeBuilder({ page })
    .withTags(axeTags)
    .include('form')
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
    contentType: 'application/json',
  });

  console.log(
    `\n[A11y ${formType} - ${locale}] ` +
      `${violations.length} violations found`,
  );

  expect(
    violations,
    `${formType} form accessibility violations in ${locale}`,
  ).toEqual([]);
}

async function expectInvalidFocusAndKeyboardOrder(
  page: Page,
  form: Locator,
  fieldNames: string[],
) {
  const firstField = form.locator(
    `input[name="${fieldNames[0]}"]`,
  );

  // Clear the first field so the form is invalid in both
  // create mode and profile edit mode.
  await firstField.fill('');

  // Submit the invalid form.
  await form.locator('button[type="submit"]').click();

  // The first invalid field should receive focus.
  await expect(firstField).toBeFocused();

  await expect(firstField).toHaveAttribute(
    'aria-invalid',
    'true',
  );

  // The error message must be associated with its input.
  const describedBy = await firstField.getAttribute(
    'aria-describedby',
  );

  expect(describedBy).toBeTruthy();

  await expect(
    form.locator(`[id="${describedBy}"]`),
  ).toBeVisible();

  // Verify sequential keyboard navigation.
  for (const fieldName of fieldNames.slice(1)) {
    await page.keyboard.press('Tab');

    await expect(
      form.locator(`input[name="${fieldName}"]`),
    ).toBeFocused();
  }

  await page.keyboard.press('Tab');

  await expect(
    form.locator('button[type="submit"]'),
  ).toBeFocused();

  // Verify reverse keyboard navigation.
  await page.keyboard.press('Shift+Tab');

  await expect(
    form.locator(
      `input[name="${fieldNames[fieldNames.length - 1]}"]`,
    ),
  ).toBeFocused();
}

for (const locale of locales) {
  test(`Create user form accessibility - ${locale.code}`, async ({
    page,
  }, testInfo) => {
    await mockDashboardApi(page);

    await page.goto(`/${locale.code}/users`);

    await expect(page.locator('html')).toHaveAttribute(
      'lang',
      locale.code,
    );

    await expect(page.locator('html')).toHaveAttribute(
      'dir',
      locale.direction,
    );

    await expect(page.getByRole('main')).toBeVisible();

    // Open the create-user dialog.
    const createButton = page.locator(
      'button:has(svg.lucide-plus)',
    );

    await expect(createButton).toBeVisible();
    await createButton.click();

    const dialog = page.getByRole('dialog');

    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName(/.+/);
    await expect(dialog).toHaveAccessibleDescription(/.+/);

    const form = dialog.locator('form');

    await expect(form).toBeVisible();

    // Verify all create form fields have accessible labels.
    await expectAccessibleFields(form, [
      'firstName',
      'lastName',
      'email',
      'age',
      'username',
      'password',
    ]);

    // Scan the form before introducing validation errors.
    await expectNoFormA11yViolations(
      page,
      locale.code,
      'create',
      testInfo,
    );

    // Verify validation, error association and keyboard order.
    await expectInvalidFocusAndKeyboardOrder(
      page,
      form,
      [
        'firstName',
        'lastName',
        'email',
        'age',
        'username',
        'password',
      ],
    );
  });

  test(`Profile edit form accessibility - ${locale.code}`, async ({
    page,
  }, testInfo) => {
    await mockDashboardApi(page);

    await page.goto(`/${locale.code}/users/1`);

    await expect(page.locator('html')).toHaveAttribute(
      'lang',
      locale.code,
    );

    await expect(page.locator('html')).toHaveAttribute(
      'dir',
      locale.direction,
    );

    await expect(page.getByRole('main')).toBeVisible();

    // Open profile edit mode.
    const editButton = page.locator(
      'button:has(svg.lucide-pencil)',
    );

    await expect(editButton).toBeVisible();
    await editButton.click();

    const form = page.locator('form');

    await expect(form).toBeVisible();

    // Verify all profile form fields have accessible labels.
    await expectAccessibleFields(form, [
      'firstName',
      'lastName',
      'email',
      'age',
    ]);

    // Scan the form before introducing validation errors.
    await expectNoFormA11yViolations(
      page,
      locale.code,
      'profile-edit',
      testInfo,
    );

    // Verify validation, error association and keyboard order.
    await expectInvalidFocusAndKeyboardOrder(
      page,
      form,
      ['firstName', 'lastName', 'email', 'age'],
    );
  });
}