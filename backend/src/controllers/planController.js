import * as planService from "../services/planService.js";

export async function list(req, res) {
  return res.json({ data: await planService.listPlans(req.user.id) });
}

export async function getById(req, res) {
  return res.json({ data: await planService.getPlan(req.user.id, req.params.id) });
}

export async function create(req, res) {
  const plan = await planService.createPlan(req.user.id, req.body ?? {});
  return res.status(201).json({ data: plan });
}

export async function update(req, res) {
  const plan = await planService.updatePlan(req.user.id, req.params.id, req.body ?? {});
  return res.json({ data: plan });
}
