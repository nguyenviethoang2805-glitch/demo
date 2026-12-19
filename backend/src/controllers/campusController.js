import * as campusesDb from "../db/campuses.js";

export async function list(req, res) {
  return res.json({ data: await campusesDb.listCampuses() });
}
