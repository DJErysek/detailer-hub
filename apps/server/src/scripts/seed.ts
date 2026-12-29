// Fills the database with a made-up studio, so the app can be tried out
// (or shown in screenshots) without typing everything in by hand.
//
//   npm run db:seed
//
// It only ADDS data and never deletes anything: existing accounts, clients
// and jobs stay as they are. Running it a second time does nothing.
//
// All people, phone numbers, e-mails (example.com) and plates are invented.
// Job dates are counted from today, so the demo always looks current.
import { eq, inArray } from "drizzle-orm";
import { ensureDefaultOwner, hashPassword, STARTER_PASSWORD } from "../auth.js";
import { db, pool } from "../db/index.js";
import { runMigrations } from "../db/migrate.js";
import { clients, jobEvents, jobItems, jobs, roles, services, users, vehicles, type JobStatus } from "../db/schema.js";

// Prices in grosze: 25000 = 250,00 zł
const SERVICES = [
  { name: "Mycie podstawowe", price: 8000 },
  { name: "Mycie premium z woskiem", price: 25000 },
  { name: "Pranie tapicerki", price: 35000 },
  { name: "Czyszczenie skóry + impregnacja", price: 40000 },
  { name: "Korekta lakieru – 1 etap", price: 90000 },
  { name: "Korekta lakieru – 2 etapy", price: 160000 },
  { name: "Powłoka ceramiczna (3 lata)", price: 180000 },
  { name: "Polerowanie reflektorów", price: 20000 },
  { name: "Czyszczenie komory silnika", price: 15000 },
  { name: "Ozonowanie wnętrza", price: 10000 },
];

const SHIFT_LEAD = { name: "Kierownik zmiany", permissions: ["clients.view", "clients.manage", "jobs.view", "jobs.create", "jobs.edit", "jobs.delete", "jobs.history", "photos.upload", "services.manage"] };

// Employees get the starter password and must change it at first login.
const EMPLOYEES = [
  { firstName: "Katarzyna", lastName: "Wójcik", username: "kwojcik", role: SHIFT_LEAD.name },
  { firstName: "Piotr", lastName: "Zieliński", username: "pzielinski", role: "Pracownik" },
  { firstName: "Michał", lastName: "Kowalczyk", username: "mkowalczyk", role: "Pracownik" },
];

const CLIENTS = [
  { name: "Jakub Mazur", phone: "+48 501 100 201", email: "jakub.mazur@example.com", notes: "Woli kontakt SMS-em.", cars: [{ make: "BMW", model: "330i Touring", plate: "PO 5T912", color: "Niebieski", year: 2021 }] },
  { name: "Magdalena Kaczmarek", phone: "+48 502 100 202", email: "m.kaczmarek@example.com", notes: null, cars: [{ make: "Toyota", model: "RAV4 Hybrid", plate: "WA 7731K", color: "Biały", year: 2022 }] },
  {
    name: "AutoFlota Sp. z o.o.",
    phone: "+48 22 100 20 30",
    email: "flota@autoflota.example",
    notes: "Faktura na firmę, płatność przelewem 14 dni.",
    cars: [
      { make: "Škoda", model: "Superb", plate: "WX 1288F", color: "Czarny", year: 2023 },
      { make: "Škoda", model: "Octavia", plate: "WX 1204F", color: "Szary", year: 2022 },
      { make: "Volkswagen", model: "Passat", plate: "WX 1377F", color: "Granatowy", year: 2021 },
    ],
  },
  { name: "Tomasz Lewandowski", phone: "+48 503 100 203", email: null, notes: null, cars: [{ make: "Audi", model: "A4 Avant", plate: "KR 4R821", color: "Srebrny", year: 2019 }] },
  { name: "Ewa Dąbrowska", phone: "+48 504 100 204", email: "ewa.dabrowska@example.com", notes: "Pies w aucie – dokładnie odkurzyć sierść.", cars: [{ make: "Volkswagen", model: "Golf", plate: "GD 2K455", color: "Czerwony", year: 2018 }] },
  { name: "Krzysztof Wiśniewski", phone: "+48 505 100 205", email: "k.wisniewski@example.com", notes: null, cars: [{ make: "Porsche", model: "911 Carrera", plate: "PO 911KW", color: "Żółty", year: 2020 }, { make: "Mercedes-Benz", model: "GLE", plate: "PO 3GL77", color: "Czarny", year: 2023 }] },
  { name: "Anna Szymańska", phone: "+48 506 100 206", email: null, notes: null, cars: [{ make: "Kia", model: "Sportage", plate: "WE 5S120", color: "Zielony", year: 2024 }] },
  { name: "Marek Wróbel", phone: "+48 507 100 207", email: "marek.wrobel@example.com", notes: "Nowy klient z polecenia.", cars: [{ make: "Tesla", model: "Model 3", plate: "WW 3TS01", color: "Biały", year: 2023 }] },
];

// plate → which car, days from today (negative = past), hour, status,
// services by name, who does it.
type DemoJob = { plate: string; day: number; hour: number; status: JobStatus; items: string[]; who?: string; notes?: string };
const JOBS: DemoJob[] = [
  { plate: "WX 1204F", day: -20, hour: 9, status: "picked_up", items: ["Mycie premium z woskiem", "Ozonowanie wnętrza"], who: "pzielinski" },
  { plate: "GD 2K455", day: -18, hour: 10, status: "picked_up", items: ["Pranie tapicerki", "Mycie podstawowe"], who: "mkowalczyk" },
  { plate: "PO 911KW", day: -15, hour: 8, status: "picked_up", items: ["Korekta lakieru – 2 etapy", "Powłoka ceramiczna (3 lata)"], who: "kwojcik", notes: "Auto na 3 dni. Klient odbiera osobiście." },
  { plate: "WA 7731K", day: -12, hour: 13, status: "picked_up", items: ["Mycie premium z woskiem"], who: "pzielinski" },
  { plate: "KR 4R821", day: -9, hour: 9, status: "picked_up", items: ["Polerowanie reflektorów", "Mycie podstawowe"], who: "mkowalczyk" },
  { plate: "WE 5S120", day: -7, hour: 11, status: "cancelled", items: ["Czyszczenie skóry + impregnacja"], notes: "Klientka odwołała – przełożyć po urlopie." },
  { plate: "WX 1377F", day: -5, hour: 9, status: "picked_up", items: ["Mycie premium z woskiem", "Czyszczenie komory silnika"], who: "pzielinski" },
  { plate: "PO 3GL77", day: -3, hour: 8, status: "picked_up", items: ["Czyszczenie skóry + impregnacja", "Mycie premium z woskiem"], who: "kwojcik" },
  { plate: "KR 4R821", day: -1, hour: 8, status: "done", items: ["Korekta lakieru – 1 etap", "Mycie premium z woskiem"], who: "kwojcik", notes: "Rysa na tylnym zderzaku zostaje – za głęboka, klient poinformowany." },
  { plate: "PO 5T912", day: 0, hour: 9, status: "in_progress", items: ["Mycie premium z woskiem", "Korekta lakieru – 1 etap", "Ozonowanie wnętrza"], who: "kwojcik" },
  { plate: "WW 3TS01", day: 0, hour: 10, status: "in_progress", items: ["Powłoka ceramiczna (3 lata)"], who: "mkowalczyk", notes: "Nowe auto – bez korekty, tylko odtłuszczenie." },
  { plate: "GD 2K455", day: 0, hour: 14, status: "done", items: ["Mycie podstawowe", "Ozonowanie wnętrza"], who: "pzielinski" },
  { plate: "WA 7731K", day: 1, hour: 13, status: "new", items: ["Pranie tapicerki"], who: "pzielinski" },
  { plate: "WX 1288F", day: 2, hour: 10, status: "new", items: ["Mycie premium z woskiem", "Pranie tapicerki"] },
  { plate: "WE 5S120", day: 4, hour: 9, status: "new", items: ["Czyszczenie skóry + impregnacja", "Mycie podstawowe"], notes: "Termin po urlopie klientki." },
];

function at(day: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + day);
  d.setHours(hour, 0, 0, 0);
  return d;
}

try {
  await runMigrations(() => {});
  await ensureDefaultOwner(() => {});

  // Already seeded? The marker is the first demo client.
  const [marker] = await db.select({ id: clients.id }).from(clients).where(eq(clients.email, CLIENTS[0].email!));
  if (marker) {
    console.log("Demo data is already in the database – nothing to do.");
  } else {
    await db.transaction(async (tx) => {
      // Price list: add what is missing, keep the studio's own prices.
      await tx.insert(services).values(SERVICES).onConflictDoNothing();
      const serviceRows = await tx.select().from(services).where(inArray(services.name, SERVICES.map((s) => s.name)));
      const serviceByName = new Map(serviceRows.map((s) => [s.name, s]));

      // Roles and employees (skipped if the login is already taken).
      await tx.insert(roles).values(SHIFT_LEAD).onConflictDoNothing();
      const roleRows = await tx.select().from(roles);
      const roleId = (name: string) => roleRows.find((r) => r.name === name)?.id;
      const passwordHash = await hashPassword(STARTER_PASSWORD);
      for (const e of EMPLOYEES) {
        if (!roleId(e.role)) continue; // role renamed or deleted by the owner
        await tx
          .insert(users)
          .values({ firstName: e.firstName, lastName: e.lastName, username: e.username, passwordHash, roleId: roleId(e.role), mustChangePassword: true })
          .onConflictDoNothing();
      }
      const people = await tx.select({ id: users.id, username: users.username }).from(users);
      const userId = (username?: string) => people.find((p) => p.username === username)?.id ?? null;
      const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.isOwner, true)).limit(1);

      // Clients with their cars.
      const vehicleByPlate = new Map<string, string>();
      for (const c of CLIENTS) {
        const [client] = await tx.insert(clients).values({ name: c.name, phone: c.phone, email: c.email, notes: c.notes }).returning({ id: clients.id });
        const cars = await tx
          .insert(vehicles)
          .values(c.cars.map((car) => ({ ...car, clientId: client.id })))
          .returning({ id: vehicles.id, plate: vehicles.plate });
        for (const car of cars) vehicleByPlate.set(car.plate!, car.id);
      }

      // Jobs, oldest first so the numbers grow with the dates.
      for (const j of JOBS) {
        const when = at(j.day, j.hour);
        const [job] = await tx
          .insert(jobs)
          .values({
            vehicleId: vehicleByPlate.get(j.plate)!,
            status: j.status,
            assignedTo: userId(j.who),
            createdBy: owner?.id ?? null,
            scheduledAt: when,
            notes: j.notes ?? null,
            createdAt: at(Math.min(j.day, 0) - 2, 12),
            updatedAt: when,
          })
          .returning({ id: jobs.id });
        await tx.insert(jobItems).values(
          j.items.map((name, position) => {
            const service = serviceByName.get(name)!;
            return { jobId: job.id, serviceId: service.id, name: service.name, price: service.price, position };
          }),
        );
        // History: created by the owner; jobs past "new" also get the status
        // change, made by whoever does the job, at the scheduled time.
        await tx.insert(jobEvents).values({ jobId: job.id, userId: owner?.id ?? null, type: "created", createdAt: at(Math.min(j.day, 0) - 2, 12) });
        if (j.status !== "new") {
          await tx.insert(jobEvents).values({ jobId: job.id, userId: userId(j.who) ?? owner?.id ?? null, type: "status", status: j.status, createdAt: when });
        }
      }
    });

    console.log(`Added: ${SERVICES.length} services, ${EMPLOYEES.length} employees, ${CLIENTS.length} clients, ${JOBS.length} jobs.`);
    console.log(`Employee logins: ${EMPLOYEES.map((e) => e.username).join(", ")} – starter password ${STARTER_PASSWORD}.`);
  }
} finally {
  await pool.end();
}
