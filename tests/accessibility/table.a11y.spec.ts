
import AxeBuilder from '@axe-core/playwright';
import {
    expect,
    test,
    type Page,
    type TestInfo,
} from '@playwright/test';

const locales = [
  {
    code: 'en',
    direction: 'ltr',
    labels: {
      users: 'Users',
      products: 'Products',
      roles: 'Role Management',
      actions: 'Actions',
      searchUsers: 'Search users...',
      sortBy: 'Sort By',
      order: 'Sort direction',
      productSearch: 'Search products...',
      productSortBy: /^Sort By:/,
      productSortOrder: /^Sort direction:/,
      pagination: 'Pagination',
      role: 'Role',
      moreRoles: '+1 Show more roles',
    },
  },
  {
    code: 'fa',
    direction: 'rtl',
    labels: {
      users: 'کاربران',
      products: 'محصولات',
      roles: 'مدیریت نقش‌ها',
      actions: 'عملیات',
      searchUsers: 'جستجوی کاربران...',
      sortBy: 'مرتب‌سازی براساس',
      order: 'جهت مرتب‌سازی',
      productSearch: 'جستجوی محصولات...',
      productSortBy: /^مرتب‌سازی براساس:/,
      productSortOrder: /^جهت مرتب‌سازی:/,
      pagination: 'صفحه‌بندی',
      role: 'نقش',
      moreRoles: '+۱ نمایش نقش‌های بیشتر',
    },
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

    if (method === 'GET' && pathname.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        json: {
          user: mockUser,
          mustChangeCredentials: false,
        },
      });
    }

    if (method === 'GET' && pathname.endsWith('/users')) {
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

    if (method === 'GET' && pathname.endsWith('/products')) {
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

    if (method === 'GET' && pathname.endsWith('/roles')) {
      return route.fulfill({
        status: 200,
        json: {
          data: [mockRole],
        },
      });
    }

    // Isolate all other API requests from the real mock database.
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

async function expectNoTableA11yViolations(
  page: Page,
  locale: string,
  tableName: string,
  testInfo: TestInfo,
) {
  const results = await new AxeBuilder({ page })
    .withTags(axeTags)
    .include('table')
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

  await testInfo.attach(`axe-${tableName}-${locale}.json`, {
    body: JSON.stringify(
      {
        locale,
        tableName,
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
    `\n[A11y ${tableName} - ${locale}] ` +
      `${violations.length} violations found`,
  );

  expect(
    violations,
    `${tableName} table accessibility violations in ${locale}`,
  ).toEqual([]);
}

for (const locale of locales) {
  test(`Users table accessibility - ${locale.code}`, async (
    { page },
    testInfo,
  ) => {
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

    const table = page.getByRole('table', {
      name: locale.labels.users,
    });

    await expect(table).toBeVisible();

    const userLink = table.getByRole('link', {
      name: 'Sara Yousefi',
    });

    await expect(userLink).toBeVisible();
    await expect(userLink).toHaveAttribute('href', /\/users\/1$/);

    await expect(
      table.getByRole('columnheader', {
        name: locale.labels.actions,
      }),
    ).toBeVisible();

    // Table rows must not become artificial keyboard controls.
    await expect(
      table.locator('tbody tr').first(),
    ).not.toHaveAttribute('tabindex');

    // Verify accessible names of the filters.
    await expect(
      page.getByRole('searchbox', {
        name: locale.labels.searchUsers,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole('combobox', {
        name: locale.labels.sortBy,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole('combobox', {
        name: locale.labels.order,
      }),
    ).toBeVisible();

    // Verify pagination navigation landmark.
    await expect(
      page.getByRole('navigation', {
        name: locale.labels.pagination,
      }),
    ).toBeVisible();

    // Verify the roles disclosure behavior.
    const moreRolesButton = table.getByRole('button', {
      name: locale.labels.moreRoles,
    });

    await expect(moreRolesButton).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await moreRolesButton.click();

    const rolesRegion = table.getByRole('region', {
      name: locale.labels.role,
    });

    await expect(rolesRegion).toBeVisible();

    await expect(moreRolesButton).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await page.keyboard.press('Escape');

    await expect(rolesRegion).toBeHidden();

    await expect(moreRolesButton).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await expect(moreRolesButton).toBeFocused();

    await expectNoTableA11yViolations(
      page,
      locale.code,
      'users',
      testInfo,
    );
  });

  test(`Products table accessibility - ${locale.code}`, async (
    { page },
    testInfo,
  ) => {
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

    const table = page.getByRole('table', {
      name: locale.labels.products,
    });

    await expect(table).toBeVisible();

    const productLink = table.getByRole('link', {
      name: 'Accessibility testing',
    });

    await expect(productLink).toBeVisible();
    await expect(productLink).toHaveAttribute(
      'href',
      /\/products\/1$/,
    );

    await expect(
      table.getByRole('columnheader', {
        name: locale.labels.actions,
      }),
    ).toBeVisible();

    await expect(
      table.locator('tbody tr').first(),
    ).not.toHaveAttribute('tabindex');

    await expect(
      page.getByRole('navigation', {
        name: locale.labels.pagination,
      }),
    ).toBeVisible();

    // Verify accessible name of the product search field.
    await expect(
      page.getByRole('searchbox', {
        name: locale.labels.productSearch,
      }),
    ).toBeVisible();

    // Verify the product sort field selector.
    await expect(
      page.getByRole('combobox', {
        name: locale.labels.productSortBy,
      }),
    ).toBeVisible();

    // Verify the product sort direction selector.
    await expect(
      page.getByRole('combobox', {
        name: locale.labels.productSortOrder,
      }),
    ).toBeVisible();

    await expectNoTableA11yViolations(
      page,
      locale.code,
      'products',
      testInfo,
    );
  });

  test(`Roles table accessibility - ${locale.code}`, async (
    { page },
    testInfo,
  ) => {
    await mockDashboardApi(page);

    await page.goto(`/${locale.code}/roles`);

    await expect(page.locator('html')).toHaveAttribute(
      'lang',
      locale.code,
    );

    await expect(page.locator('html')).toHaveAttribute(
      'dir',
      locale.direction,
    );

    const table = page.getByRole('table', {
      name: locale.labels.roles,
    });

    await expect(table).toBeVisible();

    const roleLink = table.getByRole('link', {
      name: 'Content Editor',
    });

    await expect(roleLink).toBeVisible();
    await expect(roleLink).toHaveAttribute(
      'href',
      /\/roles\/role-1$/,
    );

    await expect(
      table.getByRole('columnheader', {
        name: locale.labels.actions,
      }),
    ).toBeVisible();

    await expect(
      table.locator('tbody tr').first(),
    ).not.toHaveAttribute('tabindex');

    await expect(
      page.getByRole('searchbox', {
        name: /Search role name|جست‌وجوی نام/,
      }),
    ).toBeVisible();

    await expectNoTableA11yViolations(
      page,
      locale.code,
      'roles',
      testInfo,
    );
  });
}
