import { describe, it, expect } from 'vitest';
import { formatBillboardType, getListingVisualMeta } from './billboardFormatters';

describe('formatBillboardType', () => {
  it.each([
    ['LED_DIGITAL', '', 'LED Digital'],
    ['kiosk', '', 'Kiosk'],
    ['OTHER', 'Skywalk', 'Other (Skywalk)'],
    ['OTHER', '', 'Other'],
    ['SOMETHING_NEW', '', 'SOMETHING_NEW'],
    ['', '', ''],
  ])('%s (%s) → %s', (code, other, expected) => {
    expect(formatBillboardType(code, other)).toBe(expected);
  });
});

describe('getListingVisualMeta', () => {
  it('maps digital formats to the LED art and a Digital badge', () => {
    expect(getListingVisualMeta({ type: 'DIGITAL_SCREEN', trafficType: 'CITY_URBAN' })).toEqual({
      bg: 'led',
      badges: [{ label: 'Digital', cls: 'lb-digital' }],
    });
  });

  it('uses the highway art for highway traffic or unipoles', () => {
    expect(getListingVisualMeta({ type: 'STATIC_HOARDING', trafficType: 'HIGHWAY' })).toEqual({
      bg: 'highway',
      badges: [{ label: 'Highway', cls: 'lb-highway' }],
    });
    expect(getListingVisualMeta({ type: 'UNIPOLE', trafficType: 'RESIDENTIAL_AREA' }).bg).toBe(
      'highway',
    );
  });

  it('uses the metro art for gantries and city art otherwise', () => {
    expect(getListingVisualMeta({ type: 'GANTRY' }).bg).toBe('metro');
    expect(getListingVisualMeta({ type: 'BUS_SHELTER' }).bg).toBe('city');
    expect(getListingVisualMeta(null)).toEqual({ bg: 'city', badges: [] });
  });

  it('leads with a Featured badge only for admin-featured listings', () => {
    const { badges } = getListingVisualMeta({
      type: 'LED_DIGITAL',
      trafficType: 'COMMERCIAL_ZONE',
      featured: true,
    });
    expect(badges.map((b) => b.label)).toEqual(['Featured', 'Digital', 'Commercial']);
  });
});
