// What the client and a phone without signal see.
import { expect, test } from "@playwright/test";
import { loginAs, SHOWCASE_LINK } from "./helpers";

test("the client sees the car's status without logging in", async ({ page }) => {
  await page.goto(SHOWCASE_LINK);
  await expect(page.getByText("Państwa samochód")).toBeVisible();
  await expect(page.getByText("BMW 330i Touring").first()).toBeVisible();
  await expect(page.getByText("W trakcie pracy")).toBeVisible();
  await expect(page.getByText("Mycie premium z woskiem")).toBeVisible();

  // The signed protocol can be downloaded as a real PDF.
  const pdfLink = page.getByRole("link", { name: "Pobierz PDF" });
  const href = await pdfLink.getAttribute("href");
  const pdf = await page.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
});

test("a wrong client link says it is inactive", async ({ page }) => {
  await page.goto("/s/this-link-does-not-exist-at-all-00");
  await expect(page.getByRole("heading", { name: "Link jest nieaktywny" })).toBeVisible();
});

test("without a connection the app is blocked, and comes back by itself", async ({ page, context }) => {
  await loginAs(page, "owner");
  await page.getByRole("link", { name: "Klienci" }).click();
  const search = page.getByPlaceholder("Szukaj po nazwisku");
  await search.fill("Mazur");

  await context.setOffline(true);
  await expect(page.getByRole("alertdialog", { name: "Brak połączenia" })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  // What was typed is still there and the app works again.
  await expect(search).toHaveValue("Mazur");
  await expect(page.getByText("Jakub Mazur")).toBeVisible();
});
