import * as placeService from "../services/placeService.js";
import { parseId } from "../validation.js";

export async function list(req, res) {
  return res.json(await placeService.listPlaces(req.query));
}

export async function getById(req, res) {
  return res.json({ data: await placeService.getPlace(req.params.id) });
}

export async function submit(req, res) {
  const place = await placeService.submitPlace(req.body ?? {}, req.user.id);
  return res.status(201).json({ data: place });
}
