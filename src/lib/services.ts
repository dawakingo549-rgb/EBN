// One shared list of services. The client request screen and the technician
// profile must both use these exact names, because assignment compares them
// character for character.
export const SERVICE_TYPES = [
  'TV Repair',
  'Refrigerator',
  'Washing Machine',
  'Microwave',
  'Sound System',
  'Other Electronics',
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export function isServiceType(value: string): value is ServiceType {
  return (SERVICE_TYPES as readonly string[]).includes(value);
}