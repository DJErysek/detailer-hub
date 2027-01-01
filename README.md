# Detailer Hub

[![CI](https://github.com/DJErysek/detailer-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/DJErysek/detailer-hub/actions/workflows/ci.yml)

Open-source PWA for car detailing studios: clients, vehicles, jobs and before/after photos – made for the phone, right next to the car.

🇵🇱 *Darmowa aplikacja dla studiów detailingowych: klienci, auta, zlecenia i zdjęcia przed/po. Interfejs po polsku i angielsku.*

**▶ Live demo: [detailer-hub-demo.onrender.com](https://detailer-hub-demo.onrender.com)** – log in with one click as the owner, a shift lead or an employee. Made-up data, rebuilt every day; the first visit can take about a minute while the free server wakes up.

> 🚧 Work in progress – see the roadmap below.

## Screenshots

Made for phones – the studio uses it next to the car.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/dashboard.jpg" width="240" alt="Dashboard with job counts and a chart"><br><sub>Dashboard: jobs over time</sub></td>
    <td align="center"><img src="docs/screenshots/jobs.jpg" width="240" alt="List of jobs with statuses"><br><sub>Jobs and their status</sub></td>
    <td align="center"><img src="docs/screenshots/job.jpg" width="240" alt="Job details with SMS and pickup buttons"><br><sub>A job: one-tap SMS, status, client link</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/intake.jpg" width="240" alt="Signed vehicle intake protocol"><br><sub>Intake protocol signed on screen</sub></td>
    <td align="center"><img src="docs/screenshots/photos.jpg" width="240" alt="Before and after comparison slider"><br><sub>Before / after slider</sub></td>
    <td align="center"><img src="docs/screenshots/status.jpg" width="240" alt="Public status page for the client"><br><sub>What the client sees via the link</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/new-job.jpg" width="240" alt="Creating a job from the price list"><br><sub>New job from the price list</sub></td>
    <td align="center"><img src="docs/screenshots/client.jpg" width="240" alt="Client card with one-tap call and SMS"><br><sub>Client card: call / SMS in one tap</sub></td>
    <td align="center"><img src="docs/screenshots/roles.jpg" width="240" alt="Roles and permissions editor"><br><sub>Roles and permissions</sub></td>
  </tr>
</table>

<sub>All people, phone numbers and plates in the screenshots are made up; the car pictures and the signature are drawn placeholders.</sub>

## Features

- [x] Starter owner account with forced name / login / password change on first login
- [x] Login + password (no email needed), secure httpOnly session cookie
- [x] Account management for the owner: create, reset password, deactivate, delete
- [x] New and reset accounts get a starter password that must be replaced at the next login
- [x] Custom roles with permissions – permissions belong to the role, not to a person
- [x] Emergency password reset from the terminal for owners
- [x] Polish & English UI
- [x] Installable PWA
- [x] Clients & vehicles: search by name, phone, email or plate; one-tap call / SMS / email
- [x] Price list of services (old jobs keep the price they were made with)
- [x] Jobs: services with an automatic total, assigned employee, date, statuses (new → in progress → ready → picked up)
- [x] Before/after photos in pairs: each "before" photo starts a comparison, the "after" photo added to it turns it into a slider – shrunk on the phone before upload (fast on poor signal, GPS data removed), private to logged-in staff
- [x] "Ready for pickup" text message with car and amount filled in – sent from the studio's phone, no SMS gateway
- [x] Live updates: a job changed on one device refreshes on every other open device (Server-Sent Events)
- [x] Warning before "ready for pickup" when an "after" photo is missing; job history (who created it, who changed the status) behind its own permission
- [x] Dashboard for the last 24 h / 7 / 14 / 30 days / year: jobs by status, revenue, average job value and jobs over 24 h past their date; employees see their own work
- [x] Vehicle intake protocol: mileage, fuel level, damage, items left in the car and "before" photos, signed by the client with a finger on the screen (or on paper) – locked once signed, printable / downloadable as a PDF generated on the server (PDFKit)
- [x] Client status link: a private link (sent by SMS) where the client follows the progress step by step, sees the services and total and downloads the signed protocol – without an account, and without seeing anything meant only for the studio
- [x] No connection = the app is blocked with a clear message until it is back (nothing typed is lost); data reloads by itself afterwards
- [x] Login protection: at most 10 attempts per 15 minutes for one login from one address
- [x] Public demo with one-click logins (owner / shift lead / employee), rebuilt from made-up data at every start
- [x] Automated API tests (login, permissions, the protocol lock, the client link) run on GitHub Actions for every change
- [x] End-to-end tests: a real browser (Playwright, phone-sized) clicks through the built app – logins and roles, a job from creation to “ready”, the client link, the offline block

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, vite-plugin-pwa, i18next |
| Backend | Node.js, Fastify, Drizzle ORM, Zod, PDFKit |
| Database | PostgreSQL |
| Dev tooling | Docker Compose, npm workspaces |
| Tests | Node.js test runner, Fastify inject, Playwright, GitHub Actions |
| Code checks | TypeScript, ESLint (typescript-eslint, React hooks rules) |
| Demo hosting | Render (app), Neon (PostgreSQL) – both free plans |

## Project structure

```
apps/
  server/          Fastify API
    migrations/    SQL migrations, applied automatically on start
    src/routes/    API endpoints
    src/scripts/   terminal commands (password reset)
    src/permissions.ts  list of all permissions
    test/          API tests (npm test)
    uploads/       uploaded photos (not in git)
  web/             React PWA
    src/locales/   translations (pl, en)
    src/pages/     screens
e2e/               end-to-end tests in a real browser (npm run test:e2e)
docker-compose.yml PostgreSQL for local development
```

## Running locally

Requirements: [Node.js](https://nodejs.org) 22+ and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
npm install
npm run db:up                                    # start PostgreSQL
cp apps/server/.env.example apps/server/.env     # then set JWT_SECRET
npm run dev:server                               # API on http://localhost:3000
npm run dev:web                                  # app on http://localhost:5173
```

Open http://localhost:5173 and log in with the starter owner account:

| Login | Password |
| --- | --- |
| `admin` | `a1234567890` |

It is created automatically when the database has no accounts. Right after logging in you must enter your first and last name and choose your own login and password – until then the rest of the app is locked and the starter credentials stop working once you save.

There is no public sign-up: accounts are created by the owner in **Team**. Every new account – and every account whose password the owner resets – gets the same starter password `a1234567890`; the user must choose their own password (typed twice) right after logging in.

### Tests

Check the code for likely bugs (unused variables, wrong use of React hooks…) – GitHub runs this too:

```bash
npm run lint
```

The API tests need the database from `npm run db:up` (the server itself does not have to run):

```bash
npm test
```

They use a separate database, `detailer_hub_test`, created automatically and wiped before every test file – your own data is never touched (the tests refuse to run on a database whose name does not end with `_test`). The same tests run on GitHub for every push.

The end-to-end tests open the built app in a real browser, on a phone-sized screen, and click through it the way the studio does:

```bash
npm run build
npm run test:e2e
```

They start the app by themselves in demo mode, on its own database `detailer_hub_e2e` (the same made-up studio every time; only a database whose name ends with `_e2e` is accepted). On a computer they use the installed Google Chrome; on GitHub, Playwright installs Chromium.

### Demo data

Want to click around without typing everything in?

```bash
npm run db:seed
```

It adds a made-up studio: a price list of 10 services, 3 employees (`kwojcik` – shift lead, `pzielinski` and `mkowalczyk` – employees, all with the starter password), 8 clients with 14 cars and 15 jobs in every status, dated around today. It only **adds** data – existing accounts, clients and jobs are never touched – and running it again does nothing. All names, phone numbers, e-mails and plates are invented.

## Public demo

Try it at **https://detailer-hub-demo.onrender.com**. The demo runs the same code with `DEMO_MODE=1` (see [`render.yaml`](render.yaml) and [`apps/server/src/demo.ts`](apps/server/src/demo.ts)):

- the login screen offers one-click logins instead of a password,
- every start rebuilds the database from the made-up studio (with photos, a signed protocol and a client link), and so does a timer once a day,
- accounts, roles and passwords are read-only, so no visitor can lock the others out,
- it refuses to start on a database that has accounts it did not create – turning the demo on by mistake cannot wipe a real studio.

On the free plan the app sleeps after 15 minutes without visitors; the first visit after that takes about a minute.

To run your own: create a free PostgreSQL database on [Neon](https://neon.tech), then on [Render](https://render.com) choose **New → Blueprint**, pick this repository and paste the Neon connection string as `DATABASE_URL`.

## Photos and backups

Photos are saved as files in `apps/server/uploads/` (change it with `UPLOAD_DIR` in `apps/server/.env`); the database only stores their names. **Back up both the database and this folder** – one without the other is incomplete. The folder is in `.gitignore`, so clients' photos never end up in the repository.

## Roles and permissions

- **Owner** is a built-in role with every permission. Only owners manage accounts and roles.
- Everyone else has exactly one **role**, created by the owner in **Roles** (a starter role *Pracownik* exists on a fresh install).
- Permissions belong to the role, never to a single person: change a role and the change applies to everyone who has it. To give someone different permissions, give them a different role.
- A role that someone still has cannot be deleted – move those people to another role first.

Available permissions are listed in [`apps/server/src/permissions.ts`](apps/server/src/permissions.ts). A feature protects its API with `requirePermission("jobs.view")`.

## Forgot your password?

**Employee** – ask the owner: **Team → Reset password**. The account goes back to the starter password `a1234567890`, and a new password must be chosen at the next login.

**Owner** – if there is another owner, they can reset your password the same way. If you are the only owner, run this on the computer or server where Detailer Hub runs, in the project folder:

```bash
npm run reset-password             # shows the logins of all owners (if you forgot the login too)
npm run reset-password -- <login>  # sets the starter password for that account
```

Then log in with your login and `a1234567890` – you will be asked to choose a new password. The command also re-activates the account if it was deactivated. It needs access to the database, so only the person who runs the server can use it – nobody can do it through the app.

<details>
<summary>🇵🇱 Zapomniałeś hasła?</summary>

**Pracownik** – poproś właściciela: **Zespół → Resetuj hasło**. Konto wróci do hasła startowego `a1234567890`, a przy następnym logowaniu trzeba ustawić nowe.

**Właściciel** – jeśli w studiu jest drugi właściciel, może zresetować Ci hasło tak samo. Jeśli jesteś jedynym właścicielem, uruchom w folderze projektu, na komputerze lub serwerze, na którym działa Detailer Hub:

```bash
npm run reset-password             # pokazuje loginy wszystkich właścicieli (gdy nie pamiętasz też loginu)
npm run reset-password -- <login>  # ustawia hasło startowe dla tego konta
```

Potem zaloguj się swoim loginem i hasłem `a1234567890` – aplikacja poprosi o ustawienie nowego hasła. Polecenie odblokowuje też konto, jeśli było dezaktywowane. Działa tylko z dostępem do bazy danych, więc nikt nie zrobi tego przez samą aplikację.

</details>

## License

[MIT](LICENSE)
