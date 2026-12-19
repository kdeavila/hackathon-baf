import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCampaign } from "../lib/domain/campaign.ts";

const campaign = {
  title: "Tambores para nuestra comunidad",
  description: "Tambores y equipo de sonido",
  asset: "COP",
  target: 1000000,
  milestones: [
    { description: "Tambores", amount: 500000 },
    { description: "Accesorios", amount: 250000 },
    { description: "Equipo de sonido", amount: 250000 },
  ],
};

test("acepta una campaña cuyos hitos suman la meta", () => {
  assert.deepEqual(validateCampaign(campaign), []);
});

test("rechaza hitos que no suman la meta", () => {
  const errors = validateCampaign({ ...campaign, target: 900000 });
  assert.ok(errors.some((error) => error.field === "milestones"));
});

test("rechaza montos fraccionarios, negativos o inseguros", () => {
  for (const amount of [0.5, -1, Number.MAX_SAFE_INTEGER + 1]) {
    const errors = validateCampaign({ ...campaign, milestones: [{ description: "Hito", amount }] });
    assert.ok(errors.some((error) => error.field === "milestones.0.amount"));
  }
});
