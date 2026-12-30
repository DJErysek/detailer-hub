// Builds the vehicle intake protocol as a PDF (A4), with PDFKit.
//
// The PDF is drawn like on paper: we move a "pen" (x, y) down the page and
// write text, lines and pictures. The font is DejaVu Sans, because the fonts
// built into PDF have no Polish letters (ą, ę, ł, ś…).
import { createRequire } from "node:module";
import PDFDocument from "pdfkit";

const require = createRequire(import.meta.url);
const FONT = require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf");
const FONT_BOLD = require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf");

export type ProtocolLang = "pl" | "en";

export type ProtocolData = {
  createdAt: Date;
  scheduledAt: Date | null;
  notes: string | null;
  client: { name: string; phone: string | null; email: string | null };
  vehicle: { make: string; model: string; plate: string | null; year: number | null; color: string | null };
  items: { name: string; price: number }[];
  intake: {
    mileage: number | null;
    fuel: number | null;
    damage: string | null;
    items: string | null;
    signature: Buffer | null;
    signedAt: Date | null;
  } | null;
  photos: Buffer[]; // "before" photos (small versions), JPEG or PNG
  employee: string; // who prints the protocol
};

const TEXT = {
  pl: {
    title: "Protokół przyjęcia pojazdu",
    intakeDate: "Data przyjęcia",
    scheduled: "Planowany termin",
    client: "Klient",
    vehicle: "Pojazd",
    phone: "Telefon",
    email: "E-mail",
    plate: "Nr rejestracyjny",
    year: "Rok",
    color: "Kolor",
    state: "Stan przy przyjęciu",
    mileage: "Przebieg",
    fuel: "Poziom paliwa",
    fuelLevels: ["rezerwa", "¼", "½", "¾", "pełny"],
    damage: "Uszkodzenia i uwagi",
    noDamage: "Nie stwierdzono uszkodzeń.",
    leftItems: "Rzeczy pozostawione w pojeździe",
    noItems: "Brak.",
    services: "Zakres usług",
    total: "Razem",
    jobNotes: "Uwagi do zlecenia",
    photos: "Zdjęcia przed rozpoczęciem pracy",
    statement:
      "Klient potwierdza, że stan pojazdu opisany powyżej jest zgodny z rzeczywistością, i zleca wykonanie wymienionych usług.",
    clientSignature: "Podpis klienta",
    employeeSignature: "Podpis pracownika",
    signedOnScreen: "Podpisano na ekranie",
    notGiven: "—",
    page: (n: number, of: number) => `Strona ${n} z ${of}`,
    generated: "Wygenerowano",
  },
  en: {
    title: "Vehicle intake protocol",
    intakeDate: "Intake date",
    scheduled: "Scheduled for",
    client: "Client",
    vehicle: "Vehicle",
    phone: "Phone",
    email: "Email",
    plate: "Plate",
    year: "Year",
    color: "Colour",
    state: "Condition at intake",
    mileage: "Mileage",
    fuel: "Fuel level",
    fuelLevels: ["reserve", "¼", "½", "¾", "full"],
    damage: "Damage and remarks",
    noDamage: "No damage found.",
    leftItems: "Items left in the vehicle",
    noItems: "None.",
    services: "Services",
    total: "Total",
    jobNotes: "Job notes",
    photos: "Photos before work started",
    statement: "The client confirms that the condition of the vehicle described above is accurate and orders the listed services.",
    clientSignature: "Client's signature",
    employeeSignature: "Employee's signature",
    signedOnScreen: "Signed on screen",
    notGiven: "—",
    page: (n: number, of: number) => `Page ${n} of ${of}`,
    generated: "Generated",
  },
};

const INK = "#111827";
const MUTED = "#6b7280";
const LINE = "#d1d5db";
const ACCENT = "#0284c7";
const MARGIN = 48;

export function buildProtocol(data: ProtocolData, lang: ProtocolLang, timeZone: string): Promise<Buffer> {
  const t = TEXT[lang];
  const locale = lang === "pl" ? "pl-PL" : "en-GB";
  const dateTime = (d: Date) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(d);
  const money = (grosze: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: "PLN" }).format(grosze / 100);

  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true, // needed to write "Page 1 of N" at the end
    info: { Title: [t.title, data.vehicle.plate].filter(Boolean).join(" – "), Creator: "Detailer Hub" },
  });
  doc.registerFont("regular", FONT);
  doc.registerFont("bold", FONT_BOLD);

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = MARGIN;
  const width = doc.page.width - 2 * MARGIN;
  const bottom = () => doc.page.height - MARGIN - 20; // room for the footer

  // Start a new page when the next block would not fit.
  const ensureSpace = (height: number) => {
    if (doc.y + height > bottom()) doc.addPage();
  };

  const heading = (text: string) => {
    ensureSpace(40);
    doc.moveDown(0.8);
    doc.font("bold").fontSize(11).fillColor(ACCENT).text(text.toUpperCase(), left, doc.y, { characterSpacing: 0.5 });
    const y = doc.y + 3;
    doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.7).strokeColor(LINE).stroke();
    doc.y = y + 8;
  };

  const paragraph = (text: string, color = INK) => {
    doc.font("regular").fontSize(10).fillColor(color).text(text, left, doc.y, { width });
  };

  // ── Header ────────────────────────────────────────────────────────────
  // The protocol goes to the client, so it shows no internal job number –
  // the car's plate on the right identifies it instead.
  doc.font("bold").fontSize(20).fillColor(INK).text(t.title, left, MARGIN, { width: width - 140 });
  if (data.vehicle.plate) {
    doc
      .font("bold")
      .fontSize(14)
      .fillColor(ACCENT)
      .text(data.vehicle.plate, left + width - 140, MARGIN + 3, { width: 140, align: "right" });
  }
  doc.y = Math.max(doc.y, MARGIN + 30);
  doc.font("regular").fontSize(10).fillColor(MUTED).text(`${t.intakeDate}: ${dateTime(data.createdAt)}`, left, doc.y + 4);
  if (data.scheduledAt) doc.text(`${t.scheduled}: ${dateTime(data.scheduledAt)}`);

  // ── Client and vehicle, side by side ──────────────────────────────────
  const column = (x: number, w: number, title: string, main: string, rows: [string, string | null][]) => {
    let y = top;
    doc.font("bold").fontSize(9).fillColor(MUTED).text(title.toUpperCase(), x, y, { width: w, characterSpacing: 0.5 });
    y = doc.y + 4;
    doc.font("bold").fontSize(12).fillColor(INK).text(main, x, y, { width: w });
    y = doc.y + 4;
    for (const [label, value] of rows) {
      if (!value) continue;
      doc.font("regular").fontSize(9.5).fillColor(MUTED).text(`${label}: `, x, y, { width: w, continued: true });
      doc.fillColor(INK).text(value);
      y = doc.y + 2;
    }
    return y;
  };
  doc.moveDown(1.2);
  const boxPadding = 12;
  const top = doc.y + boxPadding;
  const half = (width - 16) / 2;
  const v = data.vehicle;
  const endLeft = column(left + boxPadding, half - 2 * boxPadding, t.client, data.client.name, [
    [t.phone, data.client.phone],
    [t.email, data.client.email],
  ]);
  const endRight = column(left + half + 16 + boxPadding, half - 2 * boxPadding, t.vehicle, `${v.make} ${v.model}`, [
    [t.plate, v.plate],
    [t.year, v.year ? String(v.year) : null],
    [t.color, v.color],
  ]);
  const boxBottom = Math.max(endLeft, endRight) + boxPadding - 2;
  for (const x of [left, left + half + 16]) {
    doc.roundedRect(x, top - boxPadding, half, boxBottom - top + boxPadding, 6).lineWidth(0.8).strokeColor(LINE).stroke();
  }
  doc.y = boxBottom;

  // ── Condition at intake ───────────────────────────────────────────────
  const intake = data.intake;
  heading(t.state);
  const rowY = doc.y;
  doc.font("regular").fontSize(9.5).fillColor(MUTED).text(t.mileage, left, rowY);
  doc
    .font("bold")
    .fontSize(12)
    .fillColor(INK)
    .text(intake?.mileage != null ? `${new Intl.NumberFormat(locale).format(intake.mileage)} km` : t.notGiven, left, rowY + 14);

  // Fuel gauge: four segments, filled up to the level.
  const fuelX = left + width / 2;
  doc.font("regular").fontSize(9.5).fillColor(MUTED).text(t.fuel, fuelX, rowY);
  const segment = 28;
  for (let i = 0; i < 4; i++) {
    const filled = intake?.fuel != null && i < intake.fuel;
    doc
      .roundedRect(fuelX + i * (segment + 3), rowY + 16, segment, 12, 2)
      .lineWidth(0.8)
      .fillAndStroke(filled ? ACCENT : "#ffffff", filled ? ACCENT : LINE);
  }
  doc
    .font("bold")
    .fontSize(11)
    .fillColor(INK)
    .text(intake?.fuel != null ? t.fuelLevels[intake.fuel] : t.notGiven, fuelX + 4 * (segment + 3) + 6, rowY + 15);
  doc.y = rowY + 40;

  heading(t.damage);
  paragraph(intake?.damage || t.noDamage, intake?.damage ? INK : MUTED);
  heading(t.leftItems);
  paragraph(intake?.items || t.noItems, intake?.items ? INK : MUTED);

  // ── Services ──────────────────────────────────────────────────────────
  heading(t.services);
  for (const item of data.items) {
    ensureSpace(20);
    const y = doc.y;
    doc.font("regular").fontSize(10).fillColor(INK).text(item.name, left, y, { width: width - 110 });
    const end = doc.y;
    doc.text(money(item.price), left + width - 100, y, { width: 100, align: "right" });
    doc.y = end + 4;
  }
  ensureSpace(24);
  const totalY = doc.y + 2;
  doc.moveTo(left + width - 200, totalY).lineTo(left + width, totalY).lineWidth(0.7).strokeColor(LINE).stroke();
  doc.font("bold").fontSize(11).fillColor(INK).text(t.total, left + width - 200, totalY + 6, { width: 90 });
  doc.text(money(data.items.reduce((sum, i) => sum + i.price, 0)), left + width - 110, totalY + 6, { width: 110, align: "right" });

  if (data.notes) {
    heading(t.jobNotes);
    paragraph(data.notes);
  }

  // ── "Before" photos: four in a row ────────────────────────────────────
  if (data.photos.length) {
    heading(t.photos);
    const gap = 8;
    const size = (width - 3 * gap) / 4;
    data.photos.forEach((photo, i) => {
      const col = i % 4;
      if (col === 0) {
        ensureSpace(size * 0.75 + gap);
        if (i > 0) doc.y += gap;
      }
      const y = doc.y;
      const x = left + col * (size + gap);
      // "cover" fills the frame and lets the rest stick out – the clip cuts it off.
      doc.save();
      doc.rect(x, y, size, size * 0.75).clip();
      try {
        doc.image(photo, x, y, { cover: [size, size * 0.75], align: "center", valign: "center" });
      } catch {
        // Not a picture PDFKit can read (e.g. WebP) – leave an empty frame.
      }
      doc.restore();
      doc.rect(x, y, size, size * 0.75).lineWidth(0.5).strokeColor(LINE).stroke();
      if (col === 3 || i === data.photos.length - 1) doc.y = y + size * 0.75;
    });
  }

  // ── Statement and signatures ──────────────────────────────────────────
  ensureSpace(150);
  doc.moveDown(1.5);
  paragraph(t.statement, MUTED);
  doc.moveDown(1);
  const signTop = doc.y;
  const signHeight = 70;
  const signWidth = (width - 40) / 2;
  if (intake?.signature) {
    try {
      doc.image(intake.signature, left, signTop, { fit: [signWidth, signHeight], align: "center", valign: "bottom" });
    } catch {
      // A damaged picture must not stop the protocol from being printed.
    }
  }
  const lineY = signTop + signHeight + 4;
  for (const x of [left, left + signWidth + 40]) {
    doc.moveTo(x, lineY).lineTo(x + signWidth, lineY).lineWidth(0.8).strokeColor(INK).stroke();
  }
  doc.font("regular").fontSize(9).fillColor(MUTED);
  doc.text(t.clientSignature, left, lineY + 5, { width: signWidth, align: "center" });
  if (intake?.signedAt) {
    doc.text(`${t.signedOnScreen}: ${dateTime(intake.signedAt)}`, left, doc.y + 1, { width: signWidth, align: "center" });
  }
  doc.text(t.employeeSignature, left + signWidth + 40, lineY + 5, { width: signWidth, align: "center" });
  doc.fillColor(INK).text(data.employee, left + signWidth + 40, doc.y + 1, { width: signWidth, align: "center" });

  // ── Footer on every page ──────────────────────────────────────────────
  const range = doc.bufferedPageRange();
  const generated = `${t.generated}: ${dateTime(new Date())}`;
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const y = doc.page.height - MARGIN;
    // Writing below the bottom margin would make PDFKit add a page – lower it for the footer.
    doc.page.margins.bottom = 0;
    doc.font("regular").fontSize(8).fillColor(MUTED);
    doc.text(`${t.title} · ${generated}`, left, y, { width, lineBreak: false });
    doc.text(t.page(i + 1, range.count), left, y, { width, align: "right", lineBreak: false });
  }

  doc.end();
  return done;
}
