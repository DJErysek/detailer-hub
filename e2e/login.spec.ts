// Logging in and what each role can see.
import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("the owner sees everything, including the team and roles", async ({ page }) => {
  await loginAs(page, "owner");
  await expect(page.getByText("To wersja demo")).toBeVisible();
  for (const tab of ["Pulpit", "Zlecenia", "Klienci", "Cennik", "Zespół", "Role"]) {
    await expect(page.getByRole("link", { name: tab })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Finanse" })).toBeVisible();
});

test("an employee only sees what is needed next to the car", async ({ page }) => {
  await loginAs(page, "employee");
  await expect(page.getByRole("link", { name: "Zlecenia" })).toBeVisible();
  for (const tab of ["Cennik", "Zespół", "Role"]) {
    await expect(page.getByRole("link", { name: tab })).toHaveCount(0);
  }
  await expect(page.getByRole("heading", { name: "Finanse" })).toHaveCount(0);
});

test("logging out goes back to the login screen", async ({ page }) => {
  await loginAs(page, "lead");
  await page.getByRole("button", { name: "Wyloguj" }).click();
  await expect(page.getByRole("heading", { name: "Wypróbuj demo" })).toBeVisible();
  // The session is really gone, not just hidden.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Wypróbuj demo" })).toBeVisible();
});

test("the language can be switched to English", async ({ page }) => {
  await loginAs(page, "owner");
  await page.getByRole("button", { name: "en", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hi, Adam!" })).toBeVisible();
  await page.getByRole("button", { name: "pl", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cześć, Adam!" })).toBeVisible();
});

test("the demo does not let visitors change accounts", async ({ page }) => {
  await loginAs(page, "owner");
  await page.getByRole("link", { name: "Zespół" }).click();
  await page.getByRole("button", { name: "Resetuj hasło" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Resetuj hasło" }).click();
  await expect(dialog).toContainText("W wersji demo nie można zmieniać kont");
  await dialog.getByRole("button", { name: "OK" }).click();
  await expect(dialog).toBeHidden();
});
