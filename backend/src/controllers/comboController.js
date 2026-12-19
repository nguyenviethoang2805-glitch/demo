import * as comboService from "../services/comboService.js";

export async function suggest(req, res) {
  return res.json(await comboService.suggestCombos(req.query));
}
