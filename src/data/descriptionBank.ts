export const INTERSECTIONS = [
  'Maple Avenue and 3rd Street',
  'Oak Street and River Road',
  'Elm Street and Park Avenue',
  'Cedar Lane and 5th Street',
  'Pine Street and Main Street',
  'Washington Avenue and 2nd Street',
  'Lake Road and Hill Street',
  'Highland Avenue and 7th Street',
  'Union Street and Bridge Road',
  'Lincoln Avenue and 1st Street',
] as const;

export const ROOMS = [
  'kitchen',
  'living room',
  'primary bedroom',
  'main bathroom',
  'basement',
  'garage',
  'home office',
  'dining room',
] as const;

export const AUTO_DESCRIPTION_TEMPLATES = [
  'Rear-end collision at {intersection} while stopped in traffic. Insured vehicle sustained damage to the rear bumper.',
  'Side-swipe at {intersection} during a lane change. Both doors on the passenger side were damaged.',
  'Insured vehicle struck by another car turning across traffic at {intersection}. Front fender and headlight damaged.',
  'Windscreen cracked by road debris while driving through {intersection}. No injuries reported at the scene.',
  'Parked vehicle hit by an unknown driver near {intersection}. Rear tail light and bumper damaged.',
  'Collision with a delivery van that failed to yield at {intersection}. Passenger door and mirror damaged.',
  'Insured vehicle skidded on a wet road near {intersection} and struck a kerb. Front wheel and suspension damaged.',
  'Hit-and-run at {intersection} while the insured vehicle was waiting at a red light. Driver-side mirror and panel damaged.',
] as const;

export const PROPERTY_DESCRIPTION_TEMPLATES = [
  'Water damage to {room} following a supply-line failure. Repairs to flooring and drywall required.',
  'Burst pipe in {room} caused standing water across the floor. Cabinets and skirting boards were damaged.',
  'Storm water entered {room} through a damaged roof section. Ceiling panels and carpet were affected.',
  'Smoke damage to {room} after a kitchen fire spread through the ventilation duct. Walls require cleaning and repainting.',
  'Theft of electronic equipment from {room} after a forced entry through the rear window. A police report was filed.',
  'Mould discovered across {room} walls following a slow leak. Remediation and replastering are needed.',
  'Hail damaged the window frames in {room}, allowing rain to enter. Flooring and furniture were affected.',
  'A falling tree branch broke the window in {room}. Glass, frame, and nearby furniture were damaged.',
] as const;

export interface DescriptionPlaceholders {
  intersection?: string;
  room?: string;
}

export function fillDescriptionTemplate(
  template: string,
  placeholders: DescriptionPlaceholders,
): string {
  return template
    .replaceAll('{intersection}', placeholders.intersection ?? '')
    .replaceAll('{room}', placeholders.room ?? '');
}
