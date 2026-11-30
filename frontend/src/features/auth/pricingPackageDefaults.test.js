import { describe, it, expect } from 'vitest';
import { toDays, buildDefaultPackages, CANDIDATE_TIERS } from './pricingPackageDefaults';
import { serializePricingPackages } from './registrationMappers';

describe('pricingPackageDefaults', () => {
  describe('toDays', () => {
    it('converts duration units to normalized days', () => {
      expect(toDays(1, 'days')).toBe(1);
      expect(toDays(14, 'DAYS')).toBe(14);
      expect(toDays(2, 'weeks')).toBe(14);
      expect(toDays(3, 'months')).toBe(90);
      expect(toDays(1, 'years')).toBe(365);
      expect(toDays(2, 'YEARS')).toBe(730);
    });

    it('defaults to months (30 days) when unit is unknown or omitted', () => {
      expect(toDays(2, '')).toBe(60);
      expect(toDays(2, 'unknown')).toBe(60);
    });

    it('handles zero and invalid values defensively', () => {
      expect(toDays(0, 'days')).toBe(0);
      expect(toDays('abc', 'months')).toBe(0);
      expect(toDays(null, 'weeks')).toBe(0);
    });
  });

  describe('buildDefaultPackages - 3 default package tiers without autofilled discounts', () => {
    it('returns 3 package tiers: 1 base tier and 2 blank promotional tiers with distinct durations (3 and 6 months)', () => {
      const pkgs = buildDefaultPackages(null, 1, 'months');
      expect(pkgs).toHaveLength(3);

      // Row 1: Base tier
      expect(pkgs[0].isBase).toBe(true);
      expect(pkgs[0].num).toBe('1');
      expect(pkgs[0].unit).toBe('months');
      expect(pkgs[0].durationDays).toBe(30);
      expect(pkgs[0].rate).toBe('');
      expect(pkgs[0].note).toBe('');
      expect(pkgs[0].notePlaceholder).toBe('Standard');
      expect(pkgs[0].isCustomRate).toBe(false);

      // Row 2: Blank promotional tier with default duration of 3 months
      expect(pkgs[1].isBase).toBe(false);
      expect(pkgs[1].num).toBe('3');
      expect(pkgs[1].unit).toBe('months');
      expect(pkgs[1].durationDays).toBe(90);
      expect(pkgs[1].rate).toBe('');
      expect(pkgs[1].note).toBe('');
      expect(pkgs[1].notePlaceholder).toBe('30% off');
      expect(pkgs[1].isCustomRate).toBe(false);

      // Row 3: Blank promotional tier with default duration of 6 months
      expect(pkgs[2].isBase).toBe(false);
      expect(pkgs[2].num).toBe('6');
      expect(pkgs[2].unit).toBe('months');
      expect(pkgs[2].durationDays).toBe(180);
      expect(pkgs[2].rate).toBe('');
      expect(pkgs[2].note).toBe('');
      expect(pkgs[2].notePlaceholder).toBe('Best value');
      expect(pkgs[2].isCustomRate).toBe(false);
    });

    it('defaults base duration to 1 when minVal is omitted, null, or invalid', () => {
      const pkgOmitted = buildDefaultPackages(5000);
      expect(pkgOmitted).toHaveLength(3);
      expect(pkgOmitted[0].num).toBe('1');
      expect(pkgOmitted[0].unit).toBe('months');
      expect(pkgOmitted[0].durationDays).toBe(30);
      expect(pkgOmitted[0].rate).toBe('');

      const pkgInvalid = buildDefaultPackages(5000, 'abc', 'days');
      expect(pkgInvalid).toHaveLength(3);
      expect(pkgInvalid[0].num).toBe('1');
      expect(pkgInvalid[0].unit).toBe('days');
      expect(pkgInvalid[0].durationDays).toBe(1);
    });

    it('keeps all rates blank even when startPrice is provided so no 10% or 30% discounts are autofilled', () => {
      const pkgs = buildDefaultPackages('150,000', 1, 'months');
      expect(pkgs).toHaveLength(3);
      expect(pkgs[0].isBase).toBe(true);
      expect(pkgs[0].rate).toBe('');
      expect(pkgs[0].note).toBe('');

      expect(pkgs[1].isBase).toBe(false);
      expect(pkgs[1].rate).toBe('');
      expect(pkgs[1].note).toBe('');

      expect(pkgs[2].isBase).toBe(false);
      expect(pkgs[2].rate).toBe('');
      expect(pkgs[2].note).toBe('');
    });

    it('respects custom minimum booking duration values and units for the base tier', () => {
      const pkgDays = buildDefaultPackages(1000, 7, 'days');
      expect(pkgDays).toHaveLength(3);
      expect(pkgDays[0].num).toBe('7');
      expect(pkgDays[0].unit).toBe('days');
      expect(pkgDays[0].durationDays).toBe(7);
      // First available candidate tiers strictly greater than 7 days are 1 month (30d) and 3 months (90d)
      expect(pkgDays[1].num).toBe('1');
      expect(pkgDays[1].unit).toBe('months');
      expect(pkgDays[1].durationDays).toBe(30);
      expect(pkgDays[2].num).toBe('3');
      expect(pkgDays[2].unit).toBe('months');
      expect(pkgDays[2].durationDays).toBe(90);

      const pkgWeeks = buildDefaultPackages(1000, 2, 'weeks');
      expect(pkgWeeks).toHaveLength(3);
      expect(pkgWeeks[0].num).toBe('2');
      expect(pkgWeeks[0].unit).toBe('weeks');
      expect(pkgWeeks[0].durationDays).toBe(14);
      expect(pkgWeeks[1].num).toBe('1');
      expect(pkgWeeks[1].unit).toBe('months');
      expect(pkgWeeks[2].num).toBe('3');
      expect(pkgWeeks[2].unit).toBe('months');

      const pkgYears = buildDefaultPackages(1000, 1, 'years');
      expect(pkgYears).toHaveLength(3);
      expect(pkgYears[0].num).toBe('1');
      expect(pkgYears[0].unit).toBe('years');
      expect(pkgYears[0].durationDays).toBe(365);
      // Candidates greater than 1 year (365d) are 2 years (730d) and 3 years (1095d)
      expect(pkgYears[1].num).toBe('2');
      expect(pkgYears[1].unit).toBe('years');
      expect(pkgYears[1].durationDays).toBe(730);
      expect(pkgYears[2].num).toBe('3');
      expect(pkgYears[2].unit).toBe('years');
      expect(pkgYears[2].durationDays).toBe(1095);
    });

    it('dynamically adapts promotional tier default durations for 3-month, 6-month, and multi-year bases to eliminate collisions', () => {
      // Case 1: 3-month base (90 days) -> Candidates > 90d are 6 months (180d) and 1 year (365d)
      const pkgs3m = buildDefaultPackages(1000, 3, 'months');
      expect(pkgs3m[0].durationDays).toBe(90);
      expect(pkgs3m[1].num).toBe('6');
      expect(pkgs3m[1].unit).toBe('months');
      expect(pkgs3m[1].durationDays).toBe(180);
      expect(pkgs3m[2].num).toBe('1');
      expect(pkgs3m[2].unit).toBe('years');
      expect(pkgs3m[2].durationDays).toBe(365);

      // Verify serialization without duplicate duration error when owner fills promo rates
      pkgs3m[1].rate = '250000';
      pkgs3m[2].rate = '450000';
      expect(() => serializePricingPackages(pkgs3m, 1000, 3, 'months')).not.toThrow();
      const serialized3m = serializePricingPackages(pkgs3m, 1000, 3, 'months');
      expect(serialized3m).toHaveLength(3);

      // Case 2: 6-month base (180 days) -> Candidates > 180d are 1 year (365d) and 2 years (730d)
      const pkgs6m = buildDefaultPackages(1000, 6, 'months');
      expect(pkgs6m[0].durationDays).toBe(180);
      expect(pkgs6m[1].num).toBe('1');
      expect(pkgs6m[1].unit).toBe('years');
      expect(pkgs6m[1].durationDays).toBe(365);
      expect(pkgs6m[2].num).toBe('2');
      expect(pkgs6m[2].unit).toBe('years');
      expect(pkgs6m[2].durationDays).toBe(730);

      pkgs6m[1].rate = '500000';
      pkgs6m[2].rate = '900000';
      expect(() => serializePricingPackages(pkgs6m, 1000, 6, 'months')).not.toThrow();

      // Case 3: 2-year base (730 days) -> 3 years (1095d) and fallback 4 years (1460d)
      const pkgs2y = buildDefaultPackages(1000, 2, 'years');
      expect(pkgs2y[0].durationDays).toBe(730);
      expect(pkgs2y[1].num).toBe('3');
      expect(pkgs2y[1].unit).toBe('years');
      expect(pkgs2y[1].durationDays).toBe(1095);
      expect(pkgs2y[2].num).toBe('4');
      expect(pkgs2y[2].unit).toBe('years');
      expect(pkgs2y[2].durationDays).toBe(1460);

      // Case 4: 3-year base (1095 days) -> Fallback 4 years (1460d) and 5 years (1825d)
      const pkgs3y = buildDefaultPackages(1000, 3, 'years');
      expect(pkgs3y[0].durationDays).toBe(1095);
      expect(pkgs3y[1].num).toBe('4');
      expect(pkgs3y[1].unit).toBe('years');
      expect(pkgs3y[1].durationDays).toBe(1460);
      expect(pkgs3y[2].num).toBe('5');
      expect(pkgs3y[2].unit).toBe('years');
      expect(pkgs3y[2].durationDays).toBe(1825);

      pkgs3y[1].rate = '1500000';
      pkgs3y[2].rate = '2000000';
      expect(() => serializePricingPackages(pkgs3y, 1000, 3, 'years')).not.toThrow();
    });

    it('never autofills promotional discount percentages (10%, 30%, etc.) into rate or note by default', () => {
      const testCases = [
        [1000, 1, 'days'],
        [1000, 1, 'months'],
        [1000, 3, 'months'],
        [1000, 6, 'months'],
        [1000, 1, 'years'],
        [1000, 2, 'years'],
      ];

      for (const [price, val, unit] of testCases) {
        const pkgs = buildDefaultPackages(price, val, unit);
        expect(pkgs).toHaveLength(3);
        expect(pkgs[0].isBase).toBe(true);
        expect(pkgs[0].rate).toBe('');
        expect(pkgs[1].isBase).toBe(false);
        expect(pkgs[1].rate).toBe('');
        expect(pkgs[1].note).toBe('');
        expect(pkgs[2].isBase).toBe(false);
        expect(pkgs[2].rate).toBe('');
        expect(pkgs[2].note).toBe('');
      }
    });
  });
});
