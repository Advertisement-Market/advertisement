/**
 * Canonical billboard types (backend `BillboardType` enum codes + display labels).
 *
 * Shared fallback for any screen that lists billboard formats — used while
 * `GET /api/lov/billboard-types` is loading or if it fails, so selectors never
 * render empty. Keep in sync with the backend LOV.
 */
export const DEFAULT_BILLBOARD_TYPES = [
  { code: 'LED_DIGITAL', label: 'LED Digital' },
  { code: 'STATIC_HOARDING', label: 'Static Hoarding' },
  { code: 'UNIPOLE', label: 'Unipole' },
  { code: 'GANTRY', label: 'Gantry' },
  { code: 'BUS_SHELTER', label: 'Bus Shelter' },
  { code: 'KIOSK', label: 'Kiosk' },
  { code: 'DIGITAL_SCREEN', label: 'Digital Screen' },
  { code: 'OTHER', label: 'Other' },
];
