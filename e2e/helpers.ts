import { expect, type Page } from "@playwright/test";

const BUTTONS = { owner: "Właściciel", lead: "Kierownik zmiany", employee: "Pracownik" } as const;
const FIRST_NAMES = { owner: "Adam", lead: "Katarzyna", employee: "Piotr" } as const;

// Logs in through the demo screen, exactly as a visitor does.
export async function loginAs(page: Page, role: keyof typeof BUTTONS) {
  await page.goto("/");
  await page.getByRole("button", { name: BUTTONS[role] }).click();
  await expect(page.getByRole("heading", { name: `Cześć, ${FIRST_NAMES[role]}!` })).toBeVisible();
}

// The demo's job with photos, a signed protocol and a client link.
export const SHOWCASE_PLATE = "PO 5T912";
export const SHOWCASE_LINK = "/s/demo-detailer-hub-client-status1";
