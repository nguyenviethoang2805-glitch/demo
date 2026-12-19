import * as favoritesDb from "../db/favorites.js";
import { HttpError } from "../errors.js";
import { parseId } from "../validation.js";

export async function list(req, res) {
  return res.json({ data: await favoritesDb.listUserFavorites(req.user.id) });
}

export async function get(req, res) {
  const placeId = parseId(req.params.placeId, "placeId");
  if (!(await favoritesDb.findApprovedPlaceId(placeId))) {
    throw new HttpError(404, "Approved place was not found.");
  }
  return res.json({ placeId, isFavorite: await favoritesDb.getFavorite(req.user.id, placeId) });
}

export async function set(req, res) {
  const placeId = parseId(req.params.placeId, "placeId");
  if (typeof req.body?.isFavorite !== "boolean") {
    throw new HttpError(400, "isFavorite must be a boolean.");
  }
  if (!(await favoritesDb.findApprovedPlaceId(placeId))) {
    throw new HttpError(404, "Approved place was not found.");
  }
  const isFavorite = await favoritesDb.setFavorite(req.user.id, placeId, req.body.isFavorite);
  return res.json({ placeId, isFavorite });
}
