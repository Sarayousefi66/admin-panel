import { expect, test } from "@playwright/test";

const locales = [
  {
    code: "en",
    username: "Username",
    password: "Password",
    submit: "Login",
  },
  {
    code: "fa",
    username: "نام کاربری",
    password: "رمز عبور",
    submit: "ورود",
  },
] as const;

for (const locale of locales) {
  test(`Login keyboard navigation - ${locale.code}`, async ({
    page,
  }) => {
    await page.goto(`/${locale.code}/login`);

    const username = page.getByLabel(locale.username);
    const password = page.getByLabel(locale.password);
    const submit = page.getByRole("button", {
      name: locale.submit,
    });

    // Start from the username input.
    await username.focus();
    await expect(username).toBeFocused();

    // Move forward through the form.
    await page.keyboard.press("Tab");
    await expect(password).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(submit).toBeFocused();

    // Move backward through the form.
    await page.keyboard.press("Shift+Tab");
    await expect(password).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await expect(username).toBeFocused();
  });
}