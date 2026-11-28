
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

type MockRole = {
  id: string;
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
};

const editorRole: MockRole = {
  id: 'role-editor',
  name: 'Editor',
  slug: 'editor',
  description: 'Can view users and manage products',
  isSystem: false,
};

const auditorRole: MockRole = {
  id: 'role-auditor',
  name: 'Auditor',
  slug: 'auditor',
  description: 'Can review application activity',
  isSystem: false,
};

const mockRoles: MockRole[] = [
  editorRole,
  auditorRole,
];

const mockCurrentUser = {
  id: 99,
  firstName: 'Current',
  lastName: 'Admin',
  email: 'admin@example.com',
  age: 35,
  role: 'admin',
  roles: [],
  permissions: [
    'users.view',
    'users.changeRole',
  ],
  status: 'active',
};

const mockProfile = {
  id: 1,
  firstName: 'Sara',
  lastName: 'Yousefi',
  email: 'sara@example.com',
  age: 30,
  role: 'editor',
  roles: [editorRole],
  permissions: [],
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

interface MockState {
  assignedRoles: MockRole[];
  assignRequests: number;
  revokeRequests: number;
  failRevoke: boolean;
}

async function mockDashboardApi(page: Page, failRevoke = false) {
  const state: MockState = {
    assignedRoles: [editorRole],
    assignRequests: 0,
    revokeRequests: 0,
    failRevoke,
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();

    // Current authenticated user.
    if (
      method === 'GET' &&
      pathname.endsWith('/auth/me')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          user: mockCurrentUser,
          mustChangeCredentials: false,
        },
      });
    }

    // Profile details.
    if (
      method === 'GET' &&
      pathname.endsWith('/users/1')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: mockProfile,
        },
      });
    }

    // Assigned roles.
    if (
      method === 'GET' &&
      pathname.endsWith('/users/1/roles')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: {
            roles: [...state.assignedRoles],
            assignments: [],
          },
        },
      });
    }

    // Assignable roles.
    if (
      method === 'GET' &&
      pathname.endsWith('/access-control/roles')
    ) {
      return route.fulfill({
        status: 200,
        json: {
          data: mockRoles,
        },
      });
    }

    // Assign a role.
    if (
      method === 'POST' &&
      pathname.endsWith('/users/1/roles')
    ) {
      state.assignRequests += 1;

      const body = request.postDataJSON() as {
        roleId: string;
      };

      const selectedRole = mockRoles.find(
        (role) => role.id === body.roleId,
      );

      if (
        selectedRole &&
        !state.assignedRoles.some(
          (role) => role.id === selectedRole.id,
        )
      ) {
        state.assignedRoles.push(selectedRole);
      }

      return route.fulfill({
        status: 201,
        json: {
          data: {
            id: 'assignment-1',
            userId: 1,
            roleId: body.roleId,
          },
        },
      });
    }

    // Revoke a role.
    if (
      method === 'DELETE' &&
      pathname.startsWith('/api/users/1/roles/')
    ) {
      state.revokeRequests += 1;

      if (state.failRevoke) {
        return route.fulfill({
          status: 500,
          json: {
            message: 'Unable to revoke role',
          },
        });
      }

      const roleId = decodeURIComponent(
        pathname.split('/').pop() ?? '',
      );

      state.assignedRoles = state.assignedRoles.filter(
        (role) => role.id !== roleId,
      );

      return route.fulfill({
        status: 200,
        json: {
          data: {
            userId: 1,
            roleId,
            revoked: true,
          },
        },
      });
    }

    // Isolate other requests from the real mock database.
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
        data: mockProfile,
      },
    });
  });

  return state;
}

async function openUserRolesSection(page: Page, locale: string) {
  await page.goto(`/${locale}/users/1`);

  await expect(page.locator('html')).toHaveAttribute(
    'lang',
    locale,
  );

  const direction = locale === 'fa' ? 'rtl' : 'ltr';

  await expect(page.locator('html')).toHaveAttribute(
    'dir',
    direction,
  );

  await expect(page.getByRole('main')).toBeVisible();

  const section = page.locator('section[dir]').last();

  await expect(section).toBeVisible();

  const actionButtons = section.getByRole('button');

  await expect(actionButtons).toHaveCount(2);

  const assignTrigger = actionButtons.nth(0);
  const revokeTrigger = actionButtons.nth(1);

  await expect(assignTrigger).toBeVisible();
  await expect(revokeTrigger).toBeEnabled();

  return {
    section,
    assignTrigger,
    revokeTrigger,
  };
}

async function waitForDialogAnimations(dialog: Locator) {
  await dialog.evaluate(async (element) => {
    const animations = element.getAnimations({
      subtree: true,
    });

    await Promise.all(
      animations.map((animation) =>
        animation.finished.catch(() => undefined),
      ),
    );
  });
}

async function getStableDialogLocator(
  page: Page,
  dialog: Locator,
) {
  const dialogId = await dialog.getAttribute('id');

  expect(dialogId).toBeTruthy();

  return page.locator(`[role="dialog"][id="${dialogId}"]`);
}

async function expectDialogAccessible(
  page: Page,
  testInfo: TestInfo,
  testName: string,
  locale: string,
) {
  const dialog = page.getByRole('dialog');

  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/.+/);
  await expect(dialog).toHaveAccessibleDescription(/.+/);

  await waitForDialogAnimations(dialog);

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

  await testInfo.attach(`axe-${testName}-${locale}.json`, {
    body: JSON.stringify(
      {
        locale,
        testName,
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
    `\n[A11y ${testName} - ${locale}] ` +
      `${violations.length} violations found`,
  );

  expect(
    violations,
    `${testName} dialog accessibility violations in ${locale}`,
  ).toEqual([]);

  return dialog;
}

function getDialogFooter(dialog: Locator) {
  return dialog.locator('[data-slot="dialog-footer"]');
}

for (const locale of locales) {
  test(
    `Assign user role accessibility - ${locale.code}`,
    async ({ page }, testInfo) => {
      const state = await mockDashboardApi(page);

      const {
        assignTrigger,
      } = await openUserRolesSection(page, locale.code);

      // Open the assign-role dialog.
      await assignTrigger.click();

      let dialog = await expectDialogAccessible(
        page,
        testInfo,
        'assign-roles',
        locale.code,
      );

      const checkboxes = dialog.getByRole('checkbox');

      await expect(checkboxes).toHaveCount(1);

      const checkbox = checkboxes.first();

      await expect(checkbox).toHaveAccessibleName(/.+/);
      await expect(checkbox).not.toBeChecked();

      // Escape must close the dialog.
      await page.keyboard.press('Escape');

      await expect(dialog).toBeHidden();

      // The previously focused trigger should regain focus.
      await expect(assignTrigger).toBeFocused();

      // Open the dialog again and select the available role.
      await assignTrigger.click();

      dialog = page.getByRole('dialog');

      const selectedCheckbox = dialog
        .getByRole('checkbox')
        .first();

      await expect(selectedCheckbox).toBeVisible();

      await selectedCheckbox.check();

      await expect(selectedCheckbox).toBeChecked();

      const submitButton = getDialogFooter(dialog)
        .getByRole('button')
        .last();

      await expect(submitButton).toBeEnabled();

      await submitButton.click();

      // Verify that the assign API was called.
      await expect.poll(
        () => state.assignRequests,
      ).toBe(1);

      // Successful assignment closes the dialog.
      await expect(dialog).toBeHidden();

      // The updated role should appear in the assigned roles list.
      await expect(
        page.getByText(auditorRole.name, {
          exact: true,
        }),
      ).toBeVisible();

      expect(state.assignedRoles).toHaveLength(2);
    },
  );

  test(
    `Revoke user role accessibility - ${locale.code}`,
    async ({ page }, testInfo) => {
      const state = await mockDashboardApi(page);

      const {
        section,
        revokeTrigger,
      } = await openUserRolesSection(page, locale.code);

      // Open the role selection dialog.
      await revokeTrigger.click();

      const selectionDialog = await expectDialogAccessible(
        page,
        testInfo,
        'revoke-selection',
        locale.code,
      );

      const selectionDialogById = await getStableDialogLocator(
        page,
        selectionDialog,
      );

      const checkbox = selectionDialog
        .getByRole('checkbox')
        .first();

      await expect(checkbox).toHaveCount(1);
      await expect(checkbox).toHaveAccessibleName(/.+/);

      await checkbox.check();

      await expect(checkbox).toBeChecked();

      // Open the final confirmation dialog.
      const selectionSubmitButton = getDialogFooter(
        selectionDialog,
      ).getByRole('button').last();

      await expect(selectionSubmitButton).toBeEnabled();

      await selectionSubmitButton.click();

      await expect(selectionDialogById).toBeHidden();

      const confirmationDialog = await expectDialogAccessible(
        page,
        testInfo,
        'revoke-confirmation',
        locale.code,
      );

      const confirmationDialogById = await getStableDialogLocator(
        page,
        confirmationDialog,
      );

      // Escape should close confirmation and restore selection.
      await page.keyboard.press('Escape');

      await expect(confirmationDialogById).toBeHidden();

      const restoredSelectionDialog = page.getByRole('dialog');

      await expect(restoredSelectionDialog).toBeVisible();

      const restoredCheckbox = restoredSelectionDialog
        .getByRole('checkbox')
        .first();

      // The user's previous selection must be preserved.
      await expect(restoredCheckbox).toBeChecked();

      // Open confirmation again.
      await getDialogFooter(restoredSelectionDialog)
        .getByRole('button')
        .last()
        .click();

      const secondConfirmationDialog = page.getByRole('dialog');

      await expect(secondConfirmationDialog).toBeVisible();

      const secondConfirmationDialogById =
        await getStableDialogLocator(
          page,
          secondConfirmationDialog,
        );

      const confirmButton = getDialogFooter(
        secondConfirmationDialog,
      ).getByRole('button').last();

      await expect(confirmButton).toBeEnabled();

      await confirmButton.click();

      // Verify that the revoke API was called.
      await expect.poll(
        () => state.revokeRequests,
      ).toBe(1);

      // Successful revocation closes the confirmation dialog.
      await expect(secondConfirmationDialogById).toBeHidden();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      expect(state.assignedRoles).toHaveLength(0);

      // The role is no longer present in the assigned roles section.
      await expect(
        section.getByText(editorRole.name, {
          exact: true,
        }),
      ).toBeHidden();
    },
  );

  test(
    `Revoke role failure announcement accessibility - ${locale.code}`,
    async ({ page }, testInfo) => {
      const state = await mockDashboardApi(page, true);

      const {
        revokeTrigger,
      } = await openUserRolesSection(page, locale.code);

      await revokeTrigger.click();

      const selectionDialog = await expectDialogAccessible(
        page,
        testInfo,
        'revoke-failure-selection',
        locale.code,
      );

      const checkbox = selectionDialog
        .getByRole('checkbox')
        .first();

      await checkbox.check();

      await getDialogFooter(selectionDialog)
        .getByRole('button')
        .last()
        .click();

      const confirmationDialog = await expectDialogAccessible(
        page,
        testInfo,
        'revoke-failure-confirmation',
        locale.code,
      );

      const confirmationDialogById = await getStableDialogLocator(
        page,
        confirmationDialog,
      );

      await getDialogFooter(confirmationDialog)
        .getByRole('button')
        .last()
        .click();

      // The failed request should close confirmation and
      // restore the role-selection dialog.
      await expect(confirmationDialogById).toBeHidden();

      const restoredSelectionDialog = page.getByRole('dialog');

      await expect(restoredSelectionDialog).toBeVisible();

      // The error must be announced to assistive technology.
      const errorAlert = restoredSelectionDialog.getByRole('alert');

      await expect(errorAlert).toBeVisible();
      await expect(errorAlert).toHaveText(/.+/);

      // The failed role must remain selected for retry.
      await expect(
        restoredSelectionDialog.getByRole('checkbox').first(),
      ).toBeChecked();

      await expect.poll(
        () => state.revokeRequests,
      ).toBe(1);

      // The failed dialog state must also pass Axe.
      await expectDialogAccessible(
        page,
        testInfo,
        'revoke-failure-result',
        locale.code,
      );
    },
  );
}
