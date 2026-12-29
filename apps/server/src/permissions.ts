// Every permission a role can have. Owners always have all of them.
// Managing accounts and roles is not on this list: only owners can do it.
//
// New features add their permission here and protect their routes with
// requirePermission("...") from auth.ts.
export const PERMISSIONS = [
  "clients.view", // see clients and their vehicles
  "clients.manage", // add, edit and delete clients and vehicles
  "jobs.view", // see jobs
  "jobs.create", // create new jobs
  "jobs.edit", // change jobs and their status
  "jobs.delete", // delete jobs
  "jobs.history", // see who created a job and who changed its status
  "photos.upload", // add before/after photos
  "services.manage", // edit the service catalog and prices
  "reports.view", // see statistics and revenue
] as const;

export type Permission = (typeof PERMISSIONS)[number];
