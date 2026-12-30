// TypeScript description of the database tables, used by Drizzle ORM
// to build type-safe queries. Keep it in sync with the SQL in /migrations.
import { boolean, customType, integer, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Binary data (e.g. a small PNG) stored in the database.
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  permissions: text("permissions").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  isOwner: boolean("is_owner").notNull().default(false),
  roleId: uuid("role_id").references(() => roles.id, { onDelete: "restrict" }),
  active: boolean("active").notNull().default(true),
  mustCompleteProfile: boolean("must_complete_profile").notNull().default(false),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const vehicles = pgTable("vehicles", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  make: text("make").notNull(),
  model: text("model").notNull(),
  plate: text("plate"),
  color: text("color"),
  year: integer("year"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Prices in the smallest currency unit (grosze / cents).
export const services = pgTable("services", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  price: integer("price").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const JOB_STATUSES = ["new", "in_progress", "done", "picked_up", "cancelled"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: integer("number").notNull().generatedAlwaysAsIdentity(),
  vehicleId: uuid("vehicle_id")
    .notNull()
    .references(() => vehicles.id, { onDelete: "restrict" }),
  status: text("status", { enum: JOB_STATUSES }).notNull().default("new"),
  assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  notes: text("notes"),
  shareToken: text("share_token").unique(), // the client's status link, see routes/share.ts
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const jobItems = pgTable("job_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  price: integer("price").notNull(),
  position: integer("position").notNull().default(0),
});

export const PHOTO_KINDS = ["before", "after"] as const;

export const jobPhotos = pgTable("job_photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: PHOTO_KINDS }).notNull(),
  // Set on "after" photos only: the "before" photo they are compared with.
  beforeId: uuid("before_id"),
  fileName: text("file_name").notNull(),
  thumbName: text("thumb_name").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// History of a job: "created" and every status change, with who and when.
export const jobEvents = pgTable("job_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  type: text("type", { enum: ["created", "status"] }).notNull(),
  status: text("status", { enum: JOB_STATUSES }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Vehicle intake protocol – the state of the car when the client leaves it.
export const jobIntakes = pgTable("job_intakes", {
  jobId: uuid("job_id")
    .primaryKey()
    .references(() => jobs.id, { onDelete: "cascade" }),
  mileage: integer("mileage"),
  fuel: smallint("fuel"), // 0 empty … 4 full, in quarters
  damage: text("damage"),
  items: text("items"),
  signature: bytea("signature"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type JobPhoto = typeof jobPhotos.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Vehicle = typeof vehicles.$inferSelect;
export type Role = typeof roles.$inferSelect;
