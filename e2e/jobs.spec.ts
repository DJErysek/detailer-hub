// A job from start to finish, the way the studio does it on a phone.
import { expect, test } from "@playwright/test";
import { loginAs, SHOWCASE_PLATE } from "./helpers";

test("create a job, take it through its statuses and see the history", async ({ page }) => {
  await loginAs(page, "lead");
  await page.getByRole("link", { name: "Zlecenia" }).click();
  await page.getByRole("link", { name: "Nowe zlecenie" }).click();

  // Step 1: find the client's car.
  await page.getByPlaceholder("Szukaj po nazwisku").fill("Wróbel");
  await page.getByRole("button", { name: "Tesla Model 3 · WW 3TS01" }).click();

  // Step 2: services from the price list; the total adds up.
  await page.getByRole("button", { name: /Mycie podstawowe/ }).click();
  await page.getByRole("button", { name: /Ozonowanie wnętrza/ }).click();
  await expect(page.getByText(/Razem: 180,00\s*zł/)).toBeVisible();
  await page.getByRole("button", { name: "Utwórz zlecenie" }).click();

  // The new job opens.
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: /^Zlecenie #\d+$/ })).toBeVisible();
  const status = page.getByRole("combobox");
  await expect(status).toHaveValue("new");

  await page.getByRole("button", { name: "Rozpocznij pracę" }).click();
  await expect(status).toHaveValue("in_progress");

  // No photos, so "ready" goes straight through.
  await page.getByRole("button", { name: "Oznacz jako gotowe" }).click();
  await expect(status).toHaveValue("done");
  await expect(page.getByRole("link", { name: "Powiadom klienta SMS-em" })).toHaveAttribute("href", /^sms:\+48507100207/);

  // Who did what is in the history (this role has the permission).
  const history = page.locator("section", { has: page.getByRole("heading", { name: "Historia" }) });
  await expect(history.getByText("Utworzono zlecenie")).toBeVisible();
  await expect(history.getByText("Zmiana statusu na")).toHaveCount(2);
  await expect(history.getByText(/Katarzyna Wójcik/).first()).toBeVisible();
});

test("cancelling a job asks first", async ({ page }) => {
  await loginAs(page, "owner");
  await page.getByRole("link", { name: "Zlecenia" }).click();
  // The upcoming job for Anna Szymańska's Kia (status "new").
  await page.getByRole("link", { name: /WE 5S120/ }).first().click();
  const status = page.getByRole("combobox");
  await expect(status).toHaveValue("new");

  // "Back" leaves it as it was.
  await page.getByRole("button", { name: "Anuluj zlecenie" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Wróć" }).click();
  await expect(status).toHaveValue("new");

  await page.getByRole("button", { name: "Anuluj zlecenie" }).click();
  await dialog.getByRole("button", { name: "Anuluj zlecenie" }).click();
  await expect(status).toHaveValue("cancelled");
  await expect(page.getByRole("button", { name: "Anuluj zlecenie" })).toHaveCount(0);
});

test("a job that is already signed shows its locked protocol and photos", async ({ page }) => {
  await loginAs(page, "employee");
  await page.getByRole("link", { name: "Zlecenia" }).click();
  await page.getByRole("link", { name: new RegExp(SHOWCASE_PLATE) }).first().click();
  await expect(page.getByText("Protokół podpisany – nie można go już zmienić.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Zapisz PDF" })).toBeVisible();
  await expect(page.locator("#photos img").first()).toBeVisible();
});
