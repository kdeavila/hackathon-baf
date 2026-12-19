/** Amounts are integer minor units for their currency or asset. */
export type MilestoneDraft = {
  description: string;
  amount: number;
};

export type CampaignDraft = {
  title: string;
  description: string;
  asset: string;
  target: number;
  milestones: MilestoneDraft[];
};

export type CampaignValidationError = {
  field: string;
  message: string;
};

/** Validate the campaign before persistence or escrow creation. */
export function validateCampaign(draft: CampaignDraft): CampaignValidationError[] {
  const errors: CampaignValidationError[] = [];
  const validAmount = (value: number) => Number.isSafeInteger(value) && value > 0;

  if (!draft.title.trim()) errors.push({ field: "title", message: "Ingresa el nombre de la campaña." });
  if (!draft.description.trim()) errors.push({ field: "description", message: "Describe la campaña." });
  if (!draft.asset.trim()) errors.push({ field: "asset", message: "Indica el activo de la campaña." });
  if (!validAmount(draft.target)) errors.push({ field: "target", message: "La meta debe ser un número entero positivo." });
  if (draft.milestones.length === 0) errors.push({ field: "milestones", message: "Agrega al menos un hito." });

  draft.milestones.forEach((milestone, index) => {
    if (!milestone.description.trim()) {
      errors.push({ field: `milestones.${index}.description`, message: "Describe el hito." });
    }
    if (!validAmount(milestone.amount)) {
      errors.push({ field: `milestones.${index}.amount`, message: "El monto debe ser un número entero positivo." });
    }
  });

  if (validAmount(draft.target) && draft.milestones.length > 0 && draft.milestones.every((milestone) => validAmount(milestone.amount))) {
    const sum = draft.milestones.reduce((total, milestone) => total + milestone.amount, 0);
    if (!Number.isSafeInteger(sum) || sum !== draft.target) {
      errors.push({ field: "milestones", message: "La suma de los hitos debe coincidir con la meta." });
    }
  }
  return errors;
}
