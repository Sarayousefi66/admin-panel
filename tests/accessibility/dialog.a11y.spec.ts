
import AxeBuilder from '@axe-core/playwright';
import {
    expect,
    test,
    type Page,
} from '@playwright/test';

const locales = [
  {
    code: 'en',
    direction: 'ltr',
    closeLabel: 'Close',
  },
  {
    code: 'fa',
    direction: 'rtl',
    closeLabel: 'بستن',
  },
] as const;

const mockUser = {
  id: 1,
  firstName: 'Sara',
  lastName: 'Yousefi',
  email: 'sara@example.com',
  age: 30,
  role: 'admin',
  roles: [
    {
      id: 'role-admin',
      name: 'Admin',
      slug: 'admin',
    },
    {
      id: 'role-editor',
      name: 'Editor',
      slug: 'editor',
    },
  ],
  permissions: [
    'users.view',
    'users.create',
    'users.edit',
    'users.delete',
    'products.view',
    'products.create',
    'roles.view',
    'roles.create',
  ],
  status: 'active',
};

const mockProduct = {
  id: 1,
  title: 'Accessibility testing',
  description: 'Product for accessibility testing',
  category: 'software',
  price: 125,
  image: null,
};

const mockRole = {
  id: 'role-1',
  name: 'Content Editor',
  slug: 'content-editor',
  description: 'Manage content and application data',
  isSystem: false,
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

    if (
      method === 'GET' &&
      pathname.endsWith('/auth/me')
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
      method === 'GET' &&
      pathname.endsWith('/users')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: {
            users: [mockUser],
            total: 1,
            skip: 0,
            limit: 10,
          },
        },
      });
    }

    if (
      method === 'GET' &&
      pathname.endsWith('/products')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: {
            products: [mockProduct],
            total: 1,
            skip: 0,
            limit: 10,
          },
        },
      });
    }

    if (
      method === 'GET' &&
      pathname.endsWith('/roles')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: [mockRole],
        },
      });
    }

    // Keep all other requests isolated from the real mock database.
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

async function expectNoDialogA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(axeTags)
    .include('[role="dialog"]')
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

  expect(
    violations,
    'Dialog accessibility violations',
  ).toEqual([]);
}

for (const locale of locales) {
  test(
    `Default Dialog close button accessibility - ${locale.code}`,
    async ({ page }) => {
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

      // Locate the user by the same accessible link
      // verified in the users table accessibility test.
      const userLink = page.getByRole('link', {
        name: 'Sara Yousefi',
      });

      await expect(userLink).toBeVisible();

      // Locate the table row containing the user link.
      const userRow = userLink.locator('xpath=ancestor::tr');

      const actionTrigger = userRow.getByRole('button').last();

      await expect(actionTrigger).toBeVisible();
      await actionTrigger.click();

      // Open the delete confirmation dialog.
      const deleteAction = page
        .getByRole('menuitem')
        .filter({ hasText: /delete|حذف/i });

      await expect(deleteAction).toBeVisible();
      await deleteAction.click();

      const dialog = page.getByRole('dialog');

      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(/.+/);
      await expect(dialog).toHaveAccessibleDescription(/.+/);

      // Verify the localized default close button.
      const closeButton = dialog.getByRole('button', {
        name: locale.closeLabel,
      });

      await expect(closeButton).toBeVisible();

      await expect(closeButton).toHaveAttribute(
        'aria-label',
        locale.closeLabel,
      );

      await expectNoDialogA11yViolations(page);

      await closeButton.click();

      await expect(dialog).toBeHidden();
    },
  );

  test(
    `Create product dialog close button accessibility - ${locale.code}`,
    async ({ page }) => {
      await mockDashboardApi(page);

      await page.goto(`/${locale.code}/products`);

      await expect(page.locator('html')).toHaveAttribute(
        'lang',
        locale.code,
      );

      await expect(page.locator('html')).toHaveAttribute(
        'dir',
        locale.direction,
      );

      // Open the create-product dialog.
      const createButton = page.locator(
        'button:has(svg.lucide-plus)',
      ).first();

      await expect(createButton).toBeVisible();
      await createButton.click();

      const dialog = page.getByRole('dialog');

      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(/.+/);
      await expect(dialog).toHaveAccessibleDescription(/.+/);

      // Verify the localized custom close button.
      const closeButton = dialog.getByRole('button', {
        name: locale.closeLabel,
      });

      await expect(closeButton).toBeVisible();

      await expect(closeButton).toHaveAttribute(
        'aria-label',
        locale.closeLabel,
      );

      await closeButton.click();

      await expect(dialog).toBeHidden();
    },
  );
}
