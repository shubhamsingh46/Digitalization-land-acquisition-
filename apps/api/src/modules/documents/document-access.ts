import type { Role } from "../auth/auth.types.js";

export function canAccessDocument(actor: { id: string; role: Role }, documentOwnerUserId: string | null) {
  if (actor.role === "landowner") return documentOwnerUserId !== null && documentOwnerUserId === actor.id;
  return [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
  ].includes(actor.role);
}
