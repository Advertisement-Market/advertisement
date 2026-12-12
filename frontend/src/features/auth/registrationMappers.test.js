import { describe, it, expect } from 'vitest';
import {
  mapAdvertiser,
  mapOwner,
  mapAgency,
  mapBillboardListing,
  mapListingToFormData,
  mapFormDataToPatchPayload,
  phoneOrNull,
  serializePricingPackages,
} from './registrationMappers';
import { buildDefaultPackages } from './pricingPackageDefaults';
import { FieldFormatError } from '@/lib/validators';

describe('registrationMappers - Address and Payload Structure', () => {
  describe('mapAdvertiser', () => {
    it('maps full advertiser form data including structured address with trimOrNull on optional fields', () => {
      const formData = {
        f_loginEmail: 'adv@example.com',
        f_password: 'Passw0rd!',
        f_companyName: 'Nimbus Foods',
        f_businessType: 'FMCG',
        f_website: '  https://nimbus.in  ',
        f_gst: '  27AAAAA0000A1Z5  ',
        f_pan: '  ABCDE1234F  ',
        f_firstName: 'Rohan',
        f_lastName: '  Kapoor  ',
        f_desig: 'Marketing Head',
        f_email: 'rohan@nimbus.in',
        f_phone: '+91 98765 43210',
        f_addressLine1: '12 MG Road',
        f_addressLine2: '  Suite 400  ',
        f_landmark: '  Near Metro  ',
        f_city: 'Bengaluru',
        f_state: 'Karnataka',
        f_pincode: '560001',
        f_projectTitle: 'Summer Launch',
        f_projectDesc: 'Campaign details',
        f_targetAudience: 'Youth 18-30',
        f_targetLocation: 'Bengaluru',
        f_startDate: '2026-08-01',
        f_endDate: '2026-09-01',
        f_duration: '1 month',
        f_budgetMinValue: '500,000',
        f_budgetMinUnit: 'INR',
        f_budgetMaxValue: '1,200,000',
        f_budgetMaxUnit: 'INR',
        f_flexBudget: 'yes',
        f_quoteCount: '3-5',
        f_termsAccept: true,
      };
      const selections = {
        industries: ['FMCG', 'Retail & Fashion'],
        agencyPref: ['Verified only', 'OOH Specialist'],
      };

      const result = mapAdvertiser(formData, selections);

      expect(result).toMatchObject({
        accountEmail: 'adv@example.com',
        password: 'Passw0rd!',
        companyName: 'Nimbus Foods',
        businessType: 'FMCG',
        website: 'https://nimbus.in',
        gstNumber: '27AAAAA0000A1Z5',
        panNumber: 'ABCDE1234F',
        industries: ['FMCG', 'Retail & Fashion'],
        firstName: 'Rohan',
        lastName: 'Kapoor',
        contactDesignation: 'Marketing Head',
        contactEmail: 'rohan@nimbus.in',
        contactPhone: '+91 98765 43210',
        addressLine1: '12 MG Road',
        addressLine2: 'Suite 400',
        landmark: 'Near Metro',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
        acceptedTerms: true,
      });

      expect(result.project).toMatchObject({
        title: 'Summer Launch',
        budgetMinValue: 500000,
        budgetMaxValue: 1200000,
        flexibleBudget: true,
        agencyPreferences: ['Verified only', 'OOH Specialist'],
      });
    });

    it('converts blank optional address fields to null', () => {
      const formData = {
        f_loginEmail: 'adv@example.com',
        f_password: 'Passw0rd!',
        f_companyName: 'Nimbus Foods',
        f_businessType: 'FMCG',
        f_firstName: 'Rohan',
        f_desig: 'Head',
        f_email: 'rohan@nimbus.in',
        f_phone: '9876543210',
        f_addressLine1: '12 MG Road',
        f_addressLine2: '   ',
        f_landmark: '',
        f_city: 'Bengaluru',
        f_state: 'Karnataka',
        f_pincode: '560001',
      };

      const result = mapAdvertiser(formData, {});

      expect(result.addressLine1).toBe('12 MG Road');
      expect(result.addressLine2).toBeNull();
      expect(result.landmark).toBeNull();
      expect(result.city).toBe('Bengaluru');
      expect(result.state).toBe('Karnataka');
      expect(result.pincode).toBe('560001');
    });
  });

  describe('mapOwner', () => {
    it('maps business address and billboard address with proper structured contracts', () => {
      const formData = {
        f_firstName: 'Amit',
        f_lastName: 'Patel',
        f_email: 'amit@example.com',
        f_phone: '+91 98765 43210',
        f_password: 'Passw0rd!',
        f_companyName: 'Gujarat Outdoor Media',
        f_companyPhone: '  079-1234567  ',
        f_companyReg: '  REG-1234  ',
        f_gst: '  24AAAAA0000A1Z5  ',
        f_bizAddr1: '100 Ring Road',
        f_bizAddr2: '  Near SG Highway  ',
        f_bizCity: 'Ahmedabad',
        f_bizState: 'Gujarat',
        f_bizPin: '380015',
        f_licenseNo: 'TL-999',
        f_ownership: 'Sole Proprietor',
        f_approval: 'approved',
        f_bbName: 'Prime Unipole SG Highway',
        f_bbAddr: 'Plot 45, SG Highway',
        f_bbLandmark: '  Opposite Iscon Mall  ',
        f_bbCity: 'Ahmedabad',
        f_bbState: 'Gujarat',
        f_bbPin: '380015',
        f_bbType: 'Unipole',
        f_bbWidth: '40',
        f_bbHeight: '20',
        f_bbGroundHeight: '10',
        f_facing: 'North',
        f_trafficType: 'Vehicular',
        f_audience: 'Commuters',
        f_footfall: '50,000/day',
        f_startPrice: '150,000',
        f_minBooking: '1 month',
        f_discountNote: '10% discount on 3+ months',
        f_termsAccept: true,
      };

      const result = mapOwner(formData);

      // Business Address
      expect(result.addressLine1).toBe('100 Ring Road');
      expect(result.addressLine2).toBe('Near SG Highway');
      expect(result.landmark).toBeNull();
      expect(result.city).toBe('Ahmedabad');
      expect(result.state).toBe('Gujarat');
      expect(result.pincode).toBe('380015');
      // Company phone is reduced to digits only before submission (the +91 prefix is UI-only).
      expect(result.companyPhone).toBe('0791234567');

      // Billboard Address
      expect(result.billboard).toMatchObject({
        name: 'Prime Unipole SG Highway',
        addressLine1: 'Plot 45, SG Highway',
        addressLine2: null,
        landmark: 'Opposite Iscon Mall',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
        type: 'Unipole',
        typeOther: null,
        widthFt: 40,
        heightFt: 20,
        groundHeightFt: 10,
        startPrice: 150000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
      });
    });
  });

  describe('mapAgency', () => {
    it('maps headquarters address and agency profile fields', () => {
      const formData = {
        f_loginEmail: 'agency@example.com',
        f_password: 'Passw0rd!',
        f_agencyName: 'Pixel & Print',
        f_agencyType: 'Full-Service Ad Agency',
        f_yearEst: '2014',
        f_yearsExp: '10+ years',
        f_tagline: 'Bold ideas',
        f_about: 'Full-service agency',
        f_website: 'https://pp.in',
        f_contactNo: '022-12345678',
        f_linkedin: 'https://linkedin.com/company/pp',
        f_addressLine1: '4th Floor, Pinnacle Park',
        f_addressLine2: '',
        f_landmark: 'Andheri East',
        f_city: 'Mumbai',
        f_state: 'Maharashtra',
        f_pincode: '400069',
        f_firstName: 'Priya',
        f_lastName: 'Mehta',
        f_desig: 'Director',
        f_email: 'priya@pp.in',
        f_phone: '+91 98765 43211',
        f_expertiseTags: 'OOH, Transit, Digital',
        f_languages: 'English, Hindi, Marathi',
        f_campaigns: '50+',
        f_pricingModel: 'Retainer',
        f_geoCoverage: 'National',
        f_tenderBudget: '10 Lakhs',
        f_cities: 'Mumbai, Pune',
        f_regNum: 'REG-987',
        f_gst: '27AAAAA0000A1Z5',
        f_pan: 'ABCDE1234F',
        f_client: 'Brand A, Brand B',
        f_pf_title_0: 'Summer Campaign',
        f_pf_meta_0: 'FMCG, 2025',
        f_termsAccept: true,
      };
      const selections = {
        services: ['OOH Media', 'Media Planning'],
        industries: ['Retail & Fashion', 'FMCG'],
      };

      const result = mapAgency(formData, selections);

      expect(result.addressLine1).toBe('4th Floor, Pinnacle Park');
      expect(result.addressLine2).toBeNull();
      expect(result.landmark).toBe('Andheri East');
      expect(result.city).toBe('Mumbai');
      expect(result.state).toBe('Maharashtra');
      expect(result.pincode).toBe('400069');
      expect(result.yearEstablished).toBe(2014);
      expect(result.contactNo).toBe('022-12345678');
      expect(result.expertiseTags).toEqual(['OOH', 'Transit', 'Digital']);
      expect(result.portfolio).toEqual([{ title: 'Summer Campaign', meta: 'FMCG, 2025' }]);
    });
  });

  describe('mapBillboardListing', () => {
    it('maps form data to standalone BillboardListingCreateRequest format with proper types', () => {
      const formData = {
        f_bbName: 'Prime Unipole SG Highway',
        f_bbAddr: 'Plot 45, SG Highway',
        f_bbAddr2: '  Phase 2  ',
        f_bbLandmark: '  Opposite Iscon Mall  ',
        f_bbCity: 'Ahmedabad',
        f_bbState: 'Gujarat',
        f_bbPin: '380015',
        f_bbType: 'Unipole',
        f_bbWidth: '40',
        f_bbHeight: '20',
        f_bbGroundHeight: '10',
        f_facing: 'North',
        f_trafficType: 'Vehicular',
        f_audience: 'Commuters',
        f_footfall: '50,000/day',
        f_startPrice: '150,000',
        f_minBooking: '1 month',
        f_discountNote: '10% discount on 3+ months',
      };

      const result = mapBillboardListing(formData);

      expect(result).toEqual({
        name: 'Prime Unipole SG Highway',
        addressLine1: 'Plot 45, SG Highway',
        addressLine2: 'Phase 2',
        landmark: 'Opposite Iscon Mall',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
        type: 'Unipole',
        typeOther: null,
        widthFt: 40,
        heightFt: 20,
        groundHeightFt: 10,
        facing: 'North',
        trafficType: 'Vehicular',
        trafficTypeOther: null,
        audienceType: 'Commuters',
        audienceTypeOther: null,
        footfall: '50,000/day',
        startPrice: 150000,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        discountNote: '10% discount on 3+ months',
        pricingPackages: [
          {
            durationValue: 1,
            durationUnit: 'MONTHS',
            rate: null,
            note: null,
            isBase: true,
          },
        ],
      });
    });

    it('falls back to custom traffic and audience options when other is specified', () => {
      const formData = {
        f_bbName: 'Tech Park Screen',
        f_bbAddr: 'Whitefield Main Rd',
        f_bbCity: 'Bengaluru',
        f_bbState: 'Karnataka',
        f_bbPin: '560066',
        f_bbType: 'LED Digital',
        f_bbWidth: '30',
        f_bbHeight: '15',
        f_facing: 'East',
        f_trafficType: 'other',
        f_trafficOther: 'Metro Corridor',
        f_audience: 'other',
        f_audienceOther: 'IT Professionals',
        f_startPrice: '200000',
        f_minBooking: '2 weeks',
      };

      const result = mapBillboardListing(formData);

      expect(result.trafficType).toBe('OTHER');
      expect(result.trafficTypeOther).toBe('Metro Corridor');
      expect(result.audienceType).toBe('OTHER');
      expect(result.audienceTypeOther).toBe('IT Professionals');
      expect(result.minBookingValue).toBe(2);
      expect(result.minBookingUnit).toBe('WEEKS');
      expect(result.addressLine2).toBeNull();
      expect(result.landmark).toBeNull();
      expect(result.groundHeightFt).toBeNull();
      expect(result.footfall).toBeNull();
      expect(result.discountNote).toBeNull();
    });

    it('maps uppercase OTHER codes and trims companion strings', () => {
      const formData = {
        f_bbName: 'Custom Type Billboard',
        f_bbAddr: 'Ring Road',
        f_bbCity: 'Pune',
        f_bbState: 'Maharashtra',
        f_bbPin: '411001',
        f_bbType: 'OTHER',
        f_bbTypeOther: '  Skywalk Gantries  ',
        f_bbWidth: '30',
        f_bbHeight: '15',
        f_facing: 'East',
        f_trafficType: 'OTHER',
        f_trafficOther: '  Expressway Corridor  ',
        f_audience: 'OTHER',
        f_audienceOther: '  Highway Travelers  ',
        f_startPrice: '200000',
        f_minBookingValue: 1,
        f_minBookingUnit: 'MONTHS',
      };

      const result = mapBillboardListing(formData);

      expect(result.type).toBe('OTHER');
      expect(result.typeOther).toBe('Skywalk Gantries');
      expect(result.trafficType).toBe('OTHER');
      expect(result.trafficTypeOther).toBe('Expressway Corridor');
      expect(result.audienceType).toBe('OTHER');
      expect(result.audienceTypeOther).toBe('Highway Travelers');
    });

    it('nulls out companion texts when selection is switched away from OTHER', () => {
      const formData = {
        f_bbName: 'Switched Billboard',
        f_bbAddr: 'Ring Road',
        f_bbCity: 'Pune',
        f_bbState: 'Maharashtra',
        f_bbPin: '411001',
        f_bbType: 'STATIC_HOARDING',
        f_bbTypeOther: 'Stale Custom Type',
        f_bbWidth: '30',
        f_bbHeight: '15',
        f_facing: 'East',
        f_trafficType: 'Vehicular',
        f_trafficOther: 'Stale Traffic',
        f_audience: 'Commuters',
        f_audienceOther: 'Stale Audience',
        f_startPrice: '200000',
        f_minBookingValue: 1,
        f_minBookingUnit: 'MONTHS',
      };

      const result = mapBillboardListing(formData);

      expect(result.type).toBe('STATIC_HOARDING');
      expect(result.typeOther).toBeNull();
      expect(result.trafficType).toBe('Vehicular');
      expect(result.trafficTypeOther).toBeNull();
      expect(result.audienceType).toBe('Commuters');
      expect(result.audienceTypeOther).toBeNull();
    });

    it('strictly excludes UI-only calendar and media upload fields from the API payload', () => {
      const formDataWithMediaAndCalendar = {
        f_bbName: 'Prime LED Hoarding',
        f_bbAddr: 'JVLR Junction',
        f_bbCity: 'Mumbai',
        f_bbState: 'Maharashtra',
        f_bbPin: '400076',
        f_bbType: 'LED Digital',
        f_bbWidth: '40',
        f_bbHeight: '20',
        f_facing: 'South',
        f_trafficType: 'Highway',
        f_audience: 'Commuters',
        f_startPrice: '300000',
        f_minBooking: '1 month',
        // UI-only fields from Step 2 and Step 3:
        f_photos: ['blob:http://localhost/photo1.jpg', 'blob:http://localhost/photo2.jpg'],
        f_videoUrl: 'https://youtube.com/demo',
        f_calBookedDates: ['2026-10-01', '2026-10-02'],
        f_availOption: 'available',
        f_lat: 19.1234,
        f_lng: 72.8456,
      };

      const result = mapBillboardListing(formDataWithMediaAndCalendar);

      // Verify exact 22 keys in output payload
      const expectedKeys = [
        'name',
        'addressLine1',
        'addressLine2',
        'landmark',
        'city',
        'state',
        'pincode',
        'type',
        'typeOther',
        'widthFt',
        'heightFt',
        'groundHeightFt',
        'facing',
        'trafficType',
        'trafficTypeOther',
        'audienceType',
        'audienceTypeOther',
        'footfall',
        'startPrice',
        'minBookingValue',
        'minBookingUnit',
        'discountNote',
        'pricingPackages',
      ];
      expect(Object.keys(result).sort()).toEqual(expectedKeys.sort());
      expect(Object.keys(result).length).toBe(23);

      // Explicitly assert UI-only fields are NOT present
      expect(result).not.toHaveProperty('photos');
      expect(result).not.toHaveProperty('f_photos');
      expect(result).not.toHaveProperty('videoUrl');
      expect(result).not.toHaveProperty('f_videoUrl');
      expect(result).not.toHaveProperty('calBookedDates');
      expect(result).not.toHaveProperty('availOption');
      expect(result).not.toHaveProperty('lat');
      expect(result).not.toHaveProperty('lng');
    });

    it('maps controlled f_minBookingValue and f_minBookingUnit directly without parsing heuristics', () => {
      const formData = {
        f_bbName: 'Controlled Booking Billboard',
        f_bbAddr: 'Highway Point',
        f_bbCity: 'Mumbai',
        f_bbState: 'Maharashtra',
        f_bbPin: '400001',
        f_bbType: 'LED Digital',
        f_bbWidth: '40',
        f_bbHeight: '20',
        f_facing: 'North',
        f_trafficType: 'Vehicular',
        f_audience: 'Commuters',
        f_startPrice: '350000',
        f_minBookingValue: '15',
        f_minBookingUnit: 'DAYS',
      };

      const result = mapBillboardListing(formData);

      expect(result.minBookingValue).toBe(15);
      expect(result.minBookingUnit).toBe('DAYS');
    });
  });

  describe('mapListingToFormData & mapFormDataToPatchPayload (Round-Trip Parity)', () => {
    const sampleDto = {
      id: 42,
      name: 'Highway Prime Hoarding',
      addressLine1: 'NH 48 KM Marker 45',
      addressLine2: 'Plot 12-A',
      landmark: 'Near Milestone Hotel',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411001',
      type: 'STATIC_HOARDING',
      typeOther: null,
      widthFt: 40.0,
      heightFt: 20.0,
      groundHeightFt: 15.0,
      facing: 'NORTH_EAST',
      trafficType: 'HIGHWAY',
      trafficTypeOther: null,
      audienceType: 'HIGHWAY_TRAVELERS',
      audienceTypeOther: null,
      footfall: '85,000/day',
      startPrice: 450000.0,
      minBookingValue: 2,
      minBookingUnit: 'WEEKS',
      minBookingDays: 14,
      discountNote: '10% on quarterly booking',
    };

    it('blanks out legacy "000000" placeholder pincode when mapping DTO to formData', () => {
      expect(mapListingToFormData({ pincode: '000000' }).f_bbPin).toBe('');
      expect(mapListingToFormData({ pincode: ' 000000 ' }).f_bbPin).toBe('');
      expect(mapListingToFormData({ pincode: '400050' }).f_bbPin).toBe('400050');
    });

    it('reproduces all 22 persisted fields in a full round-trip (DTO -> Form -> PATCH)', () => {
      const formData = mapListingToFormData(sampleDto);

      // Verify formData mapped properly
      expect(formData.f_bbName).toBe('Highway Prime Hoarding');
      expect(formData.f_facing).toBe('North-East');
      expect(formData.f_trafficType).toBe('Highway');
      expect(formData.f_audience).toBe('Highway Travelers');
      expect(formData.f_minBookingValue).toBe(2);
      expect(formData.f_minBookingUnit).toBe('WEEKS');

      // Round-trip to patch payload
      const patchPayload = mapFormDataToPatchPayload(formData);

      // Required fields: strict exact equality
      expect(patchPayload.name).toBe(sampleDto.name);
      expect(patchPayload.addressLine1).toBe(sampleDto.addressLine1);
      expect(patchPayload.city).toBe(sampleDto.city);
      expect(patchPayload.state).toBe(sampleDto.state);
      expect(patchPayload.pincode).toBe(sampleDto.pincode);
      expect(patchPayload.type).toBe(sampleDto.type);
      expect(patchPayload.widthFt).toBe(sampleDto.widthFt);
      expect(patchPayload.heightFt).toBe(sampleDto.heightFt);
      expect(patchPayload.groundHeightFt).toBe(sampleDto.groundHeightFt);
      expect(patchPayload.facing).toBe(sampleDto.facing);
      expect(patchPayload.trafficType).toBe(sampleDto.trafficType);
      expect(patchPayload.audienceType).toBe(sampleDto.audienceType);
      expect(patchPayload.startPrice).toBe(sampleDto.startPrice);
      expect(patchPayload.minBookingValue).toBe(sampleDto.minBookingValue);
      expect(patchPayload.minBookingUnit).toBe(sampleDto.minBookingUnit);

      // Optional text fields: null vs "" equivalence
      expect(patchPayload.addressLine2).toBe(sampleDto.addressLine2);
      expect(patchPayload.landmark).toBe(sampleDto.landmark);
      expect(patchPayload.discountNote).toBe(sampleDto.discountNote);
      expect(patchPayload.footfall).toBe(sampleDto.footfall);

      // Companion text when not OTHER must be null
      expect(patchPayload.typeOther).toBeNull();
      expect(patchPayload.trafficTypeOther).toBeNull();
      expect(patchPayload.audienceTypeOther).toBeNull();
    });

    it('round-trips OTHER with alphanumeric companion descriptions preserving digits', () => {
      const otherDto = {
        ...sampleDto,
        type: 'OTHER',
        typeOther: 'Pillar 101 Overpass',
        trafficType: 'OTHER',
        trafficTypeOther: 'Terminal 2 Airport Route',
        audienceType: 'OTHER',
        audienceTypeOther: 'Gate 4 Commuters & Tech 24/7',
      };

      const formData = mapListingToFormData(otherDto);
      expect(formData.f_bbType).toBe('OTHER');
      expect(formData.f_bbTypeOther).toBe('Pillar 101 Overpass');
      expect(formData.f_trafficType).toBe('other');
      expect(formData.f_trafficOther).toBe('Terminal 2 Airport Route');
      expect(formData.f_audience).toBe('other');
      expect(formData.f_audienceOther).toBe('Gate 4 Commuters & Tech 24/7');

      const patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.type).toBe('OTHER');
      expect(patchPayload.typeOther).toBe('Pillar 101 Overpass');
      expect(patchPayload.trafficType).toBe('OTHER');
      expect(patchPayload.trafficTypeOther).toBe('Terminal 2 Airport Route');
      expect(patchPayload.audienceType).toBe('OTHER');
      expect(patchPayload.audienceTypeOther).toBe('Gate 4 Commuters & Tech 24/7');
    });

    it('clearing optional fields transmits empty string "" so the backend clears them', () => {
      const formData = mapListingToFormData(sampleDto);

      // User clears optional fields
      formData.f_bbAddr2 = '   ';
      formData.f_bbLandmark = '';
      formData.f_discountNote = '';
      formData.f_footfall = '  ';

      const patchPayload = mapFormDataToPatchPayload(formData);

      expect(patchPayload.addressLine2).toBe('');
      expect(patchPayload.landmark).toBe('');
      expect(patchPayload.discountNote).toBe('');
      expect(patchPayload.footfall).toBe('');
    });

    it('strips leading/trailing whitespace and Unicode invisible characters from pincode and companion fields', () => {
      const formData = mapListingToFormData(sampleDto);
      formData.f_bbPin = ' 560001 ';
      let patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.pincode).toBe('560001');

      formData.f_bbPin = '560001\u200B';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.pincode).toBe('560001');

      // Companion text padded with \u200B is sent cleaned
      formData.f_bbType = 'OTHER';
      formData.f_bbTypeOther = '\u200BPillar 101 Overpass\u200B';
      formData.f_trafficType = 'other';
      formData.f_trafficOther = '  Terminal 2 Airport Route\u200B';
      formData.f_audience = 'other';
      formData.f_audienceOther = '\u200BGate 4 Commuters\u200B ';
      patchPayload = mapFormDataToPatchPayload(formData);

      expect(patchPayload.typeOther).toBe('Pillar 101 Overpass');
      expect(patchPayload.trafficTypeOther).toBe('Terminal 2 Airport Route');
      expect(patchPayload.audienceTypeOther).toBe('Gate 4 Commuters');
    });

    it('sanitizes markup and HTML tags from free-form text inputs in patch payload', () => {
      const formData = mapListingToFormData(sampleDto);
      formData.f_bbName = '<<script>script>Cyber Towers Mega Board</script>';
      formData.f_bbAddr = '12 MG Road <script>alert(1)</script>';
      formData.f_bbLandmark = '<img src=x onerror=alert(1) Near Metro Station';
      formData.f_discountNote = '<b>10% off</b> for > 3 months';

      const patchPayload = mapFormDataToPatchPayload(formData);

      expect(patchPayload.name).toBe('Cyber Towers Mega Board');
      expect(patchPayload.addressLine1).toBe('12 MG Road alert(1)');
      expect(patchPayload.landmark).toBe('img src=x onerror=alert(1) Near Metro Station');
      expect(patchPayload.discountNote).toBe('10% off for > 3 months');
    });

    it('preserves groundHeightFt when editing only unrelated fields in round-trip', () => {
      const formData = mapListingToFormData(sampleDto);
      expect(formData.f_bbGroundHeight).toBe('15');

      // Edit only name
      formData.f_bbName = 'Updated Billboard Name';
      const patchPayload = mapFormDataToPatchPayload(formData);

      expect(patchPayload.name).toBe('Updated Billboard Name');
      expect(patchPayload.groundHeightFt).toBe(15);
      expect(patchPayload.clearGroundHeight).toBe(false);
    });

    it('strictly maps null groundHeightFt without resurrecting stale draft value', () => {
      const dtoWithNull = { ...sampleDto, groundHeightFt: null, f_bbGroundHeight: '30' };
      const formData = mapListingToFormData(dtoWithNull);
      expect(formData.f_bbGroundHeight).toBe('');
    });

    it('correctly maps empty string and whitespace-only groundHeightFt to clearGroundHeight=true', () => {
      const formData = mapListingToFormData(sampleDto);

      formData.f_bbGroundHeight = '';
      let patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBeNull();
      expect(patchPayload.clearGroundHeight).toBe(true);

      formData.f_bbGroundHeight = ' ';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBeNull();
      expect(patchPayload.clearGroundHeight).toBe(true);

      formData.f_bbGroundHeight = '   ';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBeNull();
      expect(patchPayload.clearGroundHeight).toBe(true);

      formData.f_bbGroundHeight = null;
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBeNull();
      expect(patchPayload.clearGroundHeight).toBe(true);
    });

    it('hydrates representative BigDecimal values and exponential forms into plain decimal strings and round-trips', () => {
      // Representative values: plain integers, decimals, 2-scale Decimals, zero, and scientific notation
      const testCases = [
        { serverVal: 15, expectedForm: '15', expectedNum: 15 },
        { serverVal: 24.5, expectedForm: '24.5', expectedNum: 24.5 },
        { serverVal: 0, expectedForm: '0', expectedNum: 0 },
        { serverVal: '18.00', expectedForm: '18', expectedNum: 18 },
        { serverVal: '1E+1', expectedForm: '10', expectedNum: 10 },
        { serverVal: '2.5e1', expectedForm: '25', expectedNum: 25 },
        { serverVal: 0.0000001, expectedForm: '0', expectedNum: 0 },
      ];

      for (const tc of testCases) {
        const dto = { ...sampleDto, groundHeightFt: tc.serverVal };
        const formData = mapListingToFormData(dto);
        expect(formData.f_bbGroundHeight).toBe(tc.expectedForm);

        const patchPayload = mapFormDataToPatchPayload(formData);
        expect(patchPayload.groundHeightFt).toBe(tc.expectedNum);
        expect(patchPayload.clearGroundHeight).toBe(false);
      }
    });

    it('correctly maps non-negative decimal numbers including zero, leading decimals, and trailing decimals', () => {
      const formData = mapListingToFormData(sampleDto);

      formData.f_bbGroundHeight = '0';
      let patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBe(0);
      expect(patchPayload.clearGroundHeight).toBe(false);

      formData.f_bbGroundHeight = '0.0';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBe(0);
      expect(patchPayload.clearGroundHeight).toBe(false);

      formData.f_bbGroundHeight = '.5';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBe(0.5);
      expect(patchPayload.clearGroundHeight).toBe(false);

      formData.f_bbGroundHeight = '15.';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBe(15);
      expect(patchPayload.clearGroundHeight).toBe(false);

      formData.f_bbGroundHeight = '24.5';
      patchPayload = mapFormDataToPatchPayload(formData);
      expect(patchPayload.groundHeightFt).toBe(24.5);
      expect(patchPayload.clearGroundHeight).toBe(false);
    });

    it('omits groundHeightFt and clearGroundHeight when f_bbGroundHeight is undefined', () => {
      const partialData = { f_bbName: 'Partial Form Name' };
      const patchPayload = mapFormDataToPatchPayload(partialData);
      expect(patchPayload.name).toBe('Partial Form Name');
      expect(patchPayload.groundHeightFt).toBeUndefined();
      expect(patchPayload.clearGroundHeight).toBeUndefined();
    });

    it('throws FieldFormatError with field and userMessage for malformed number inputs at the mapper level', () => {
      const formData = mapListingToFormData(sampleDto);

      formData.f_bbGroundHeight = '15abc';
      try {
        mapFormDataToPatchPayload(formData);
        expect.unreachable('Should have thrown FieldFormatError');
      } catch (err) {
        expect(err).toBeInstanceOf(FieldFormatError);
        expect(err.field).toBe('f_bbGroundHeight');
        expect(err.userMessage).toBe('Ground height must be a valid number (e.g. 15 or 24.5).');
      }

      // Also verify create mappers mapBillboardListing and mapOwner throw FieldFormatError with userMessage
      expect(() => mapBillboardListing({ f_bbGroundHeight: '15abc' })).toThrow(FieldFormatError);
      expect(() => mapOwner({ f_bbGroundHeight: '15abc' })).toThrow(FieldFormatError);

      formData.f_bbGroundHeight = '1e2';
      expect(() => mapFormDataToPatchPayload(formData)).toThrow(FieldFormatError);

      formData.f_bbGroundHeight = '0x1F';
      expect(() => mapFormDataToPatchPayload(formData)).toThrow(FieldFormatError);

      formData.f_bbGroundHeight = 'abc';
      expect(() => mapFormDataToPatchPayload(formData)).toThrow(FieldFormatError);
    });

    it('ensures mapBillboardListing does not emit clearGroundHeight on create', () => {
      const createData = {
        ...mapListingToFormData(sampleDto),
        f_bbGroundHeight: '',
      };
      const createPayload = mapBillboardListing(createData);
      expect(createPayload).not.toHaveProperty('clearGroundHeight');
      expect(createPayload.groundHeightFt).toBeNull();
    });

    it('normalizes existing media items with url resolving from fileUrl or storageKey', () => {
      const dtoWithMedia = {
        ...sampleDto,
        media: [
          {
            id: 101,
            category: 'DAY_PHOTO',
            fileUrl: '/api/media/day1.jpg',
            originalName: 'd1.jpg',
            isCover: true,
          },
          {
            id: 102,
            category: 'NIGHT_PHOTO',
            fileUrl: '/api/media/night1.jpg',
            originalName: 'n1.jpg',
            isCover: false,
          },
          {
            id: 103,
            category: 'SURROUNDING_PHOTO',
            storageKey: 'surr1.jpg',
            originalName: 's1.jpg',
            isCover: false,
          },
          {
            id: 104,
            category: 'VIDEO',
            url: 'https://cdn.example.com/video.mp4',
            originalName: 'v.mp4',
          },
        ],
      };

      const formData = mapListingToFormData(dtoWithMedia);

      expect(formData.f_existingDayPhotos[0].url).toBe('/api/media/day1.jpg');
      expect(formData.f_existingNightPhotos[0].url).toBe('/api/media/night1.jpg');
      expect(formData.f_existingSurroundingPhotos[0].url).toBe('/api/media/surr1.jpg');
      expect(formData.f_existingVideo[0].url).toBe('https://cdn.example.com/video.mp4');
      expect(formData.media[0].url).toBe('/api/media/day1.jpg');
    });
  });

  describe('Initial Availability Blocked Ranges Mapping', () => {
    const baseBillboardForm = {
      f_bbName: 'Blocked Dates Board',
      f_bbAddr: 'Worli Sea Face',
      f_bbCity: 'Mumbai',
      f_bbState: 'Maharashtra',
      f_bbPin: '400018',
      f_bbType: 'LED_DIGITAL',
      f_bbWidth: '40',
      f_bbHeight: '20',
      f_facing: 'North',
      f_trafficType: 'City / Urban',
      f_audience: 'Commuters',
      f_startPrice: '300000',
      f_minBookingValue: 1,
      f_minBookingUnit: 'MONTHS',
    };

    it('serializes f_blockedDates into contiguous merged blockedRanges in mapBillboardListing and mapOwner', () => {
      const blocked = {
        '2027-01-05': 'blocked',
        '2027-01-06': 'blocked',
        '2027-01-07': 'blocked',
        '2027-01-12': 'blocked',
      };

      const listingPayload = mapBillboardListing({
        ...baseBillboardForm,
        f_blockedDates: blocked,
      });

      expect(listingPayload.blockedRanges).toEqual([
        { startDate: '2027-01-05', endDate: '2027-01-07' },
        { startDate: '2027-01-12', endDate: '2027-01-12' },
      ]);

      const ownerPayload = mapOwner({
        ...baseBillboardForm,
        f_firstName: 'Raj',
        f_lastName: 'Patel',
        f_phone: '9876543210',
        f_email: 'raj@example.com',
        f_password: 'Password123!',
        f_companyName: 'Apex OOH',
        f_bizAddr1: 'Plot 5',
        f_bizCity: 'Mumbai',
        f_bizState: 'Maharashtra',
        f_bizPin: '400018',
        f_blockedDates: blocked,
      });

      expect(ownerPayload.billboard.blockedRanges).toEqual([
        { startDate: '2027-01-05', endDate: '2027-01-07' },
        { startDate: '2027-01-12', endDate: '2027-01-12' },
      ]);
    });

    it('omits blockedRanges when f_blockedDates is empty', () => {
      const payload = mapBillboardListing({
        ...baseBillboardForm,
        f_blockedDates: {},
      });
      expect(payload).not.toHaveProperty('blockedRanges');
    });
  });

  describe('phoneOrNull', () => {
    it('strips spaces, separators and the +91 prefix down to digits only', () => {
      expect(phoneOrNull('+91  20   2222 3333')).toBe('912022223333');
      expect(phoneOrNull('  079-1234567  ')).toBe('0791234567');
      expect(phoneOrNull('\t98765\n43210 ')).toBe('9876543210');
    });

    it('leaves an already-clean digit string unchanged', () => {
      expect(phoneOrNull('2022223333')).toBe('2022223333');
      expect(phoneOrNull('9876543210')).toBe('9876543210');
    });

    it('maps empty, whitespace-only, non-digit, null and undefined to null', () => {
      expect(phoneOrNull('')).toBeNull();
      expect(phoneOrNull('   ')).toBeNull();
      expect(phoneOrNull('---')).toBeNull();
      expect(phoneOrNull(null)).toBeNull();
      expect(phoneOrNull(undefined)).toBeNull();
    });
  });

  describe('mapOwner companyPhone normalization', () => {
    it('reduces the company phone to digits only and maps blank to null', () => {
      const base = {
        f_firstName: 'Amit',
        f_lastName: 'Patel',
        f_email: 'amit@example.com',
        f_phone: '+91 98765 43210',
        f_password: 'Passw0rd!',
        f_companyName: 'Gujarat Outdoor Media',
        f_bizAddr1: '100 Ring Road',
        f_bizCity: 'Ahmedabad',
        f_bizState: 'Gujarat',
        f_bizPin: '380015',
        f_bbName: 'Prime Unipole',
        f_bbAddr: 'Plot 45',
        f_bbCity: 'Ahmedabad',
        f_bbState: 'Gujarat',
        f_bbPin: '380015',
        f_bbType: 'Unipole',
        f_bbWidth: '40',
        f_bbHeight: '20',
        f_startPrice: '150000',
        f_termsAccept: true,
      };

      expect(mapOwner({ ...base, f_companyPhone: '20 2222 3333' }).companyPhone).toBe('2022223333');
      expect(mapOwner({ ...base, f_companyPhone: '   ' }).companyPhone).toBeNull();
      expect(mapOwner({ ...base }).companyPhone).toBeNull();
    });
  });

  describe('serializePricingPackages and pricing packages mapping', () => {
    it('generates 3 default package tiers using buildDefaultPackages with blank promotional tiers', () => {
      const defs = buildDefaultPackages(5000, 1, 'months');
      expect(defs).toHaveLength(3);
      expect(defs[0].isBase).toBe(true);
      expect(defs[0].durationDays).toBe(30);
      expect(defs[0].rate).toBe('');
      expect(defs[0].notePlaceholder).toBe('Standard');
      expect(defs[1].isBase).toBe(false);
      expect(defs[1].rate).toBe('');
      expect(defs[1].notePlaceholder).toBe('30% off');
      expect(defs[2].isBase).toBe(false);
      expect(defs[2].rate).toBe('');
      expect(defs[2].notePlaceholder).toBe('Best value');
    });

    it('synthesizes base package when rawPackages is null or empty', () => {
      const res = serializePricingPackages(null, null, 2, 'weeks');
      expect(res).toEqual([
        {
          durationValue: 2,
          durationUnit: 'WEEKS',
          rate: null,
          note: null,
          isBase: true,
        },
      ]);
    });

    it('serializes configured packages with formatted rates and notes', () => {
      const raw = [
        { num: 1, unit: 'months', rate: '', note: 'Base note', isBase: true },
        { num: 3, unit: 'months', rate: '270000', note: '10% discount', isBase: false },
        { num: 1, unit: 'years', rate: '1000000', note: 'Annual special', isBase: false },
      ];
      const res = serializePricingPackages(raw, 100000, 1, 'months');
      expect(res).toEqual([
        {
          durationValue: 1,
          durationUnit: 'MONTHS',
          rate: null,
          note: 'Base note',
          isBase: true,
        },
        {
          durationValue: 3,
          durationUnit: 'MONTHS',
          rate: 270000,
          note: '10% discount',
          isBase: false,
        },
        {
          durationValue: 1,
          durationUnit: 'YEARS',
          rate: 1000000,
          note: 'Annual special',
          isBase: false,
        },
      ]);
    });

    it('throws FieldFormatError on duplicate normalized durations (e.g. 7 DAYS and 1 WEEKS)', () => {
      const raw = [
        { num: 7, unit: 'days', rate: '', note: '', isBase: true },
        { num: 1, unit: 'weeks', rate: '50000', note: 'Promo', isBase: false },
      ];
      expect(() => serializePricingPackages(raw, 50000, 7, 'days')).toThrow(FieldFormatError);
    });

    it('throws FieldFormatError when promotional tier has empty rate', () => {
      const raw = [
        { num: 1, unit: 'months', rate: '', note: '', isBase: true },
        { num: 3, unit: 'months', rate: '', note: 'Discounted note', isBase: false },
      ];
      expect(() => serializePricingPackages(raw, 50000, 1, 'months')).toThrow(FieldFormatError);
    });

    it('throws FieldFormatError when rate is zero or negative', () => {
      const rawZero = [
        { num: 1, unit: 'months', rate: '', note: '', isBase: true },
        { num: 3, unit: 'months', rate: '0', note: '', isBase: false },
      ];
      expect(() => serializePricingPackages(rawZero, 50000, 1, 'months')).toThrow(FieldFormatError);

      const rawNeg = [
        { num: 1, unit: 'months', rate: '', note: '', isBase: true },
        { num: 3, unit: 'months', rate: '-100', note: '', isBase: false },
      ];
      expect(() => serializePricingPackages(rawNeg, 50000, 1, 'months')).toThrow(FieldFormatError);
    });

    it('trims note and caps at 150 characters', () => {
      const longNote = 'A'.repeat(200);
      const raw = [{ num: 1, unit: 'months', rate: '', note: `  ${longNote}  `, isBase: true }];
      const res = serializePricingPackages(raw, 50000, 1, 'months');
      expect(res[0].note.length).toBe(150);
      expect(res[0].note).toBe('A'.repeat(150));
    });

    it('maps DTO pricingPackages to formData and round-trips to patch payload', () => {
      const dto = {
        name: 'DTO Test',
        pricingPackages: [
          {
            id: 10,
            durationValue: 1,
            durationUnit: 'MONTHS',
            rate: 100000,
            note: 'Base',
            isBase: true,
          },
          {
            id: 11,
            durationValue: 6,
            durationUnit: 'MONTHS',
            rate: 500000,
            note: 'Half-year',
            isBase: false,
          },
        ],
      };
      const formData = mapListingToFormData(dto);
      expect(formData.f_pricingPackages).toHaveLength(2);
      expect(formData.f_pricingPackages[0]).toEqual({
        id: 10,
        num: '1',
        unit: 'months',
        rate: '100000',
        note: 'Base',
        isBase: true,
      });

      const patch = mapFormDataToPatchPayload(formData);
      expect(patch.pricingPackages).toHaveLength(2);
      expect(patch.pricingPackages[0].durationDays).toBeUndefined(); // internal only
      expect(patch.pricingPackages[0].rate).toBe(100000);
      expect(patch.pricingPackages[1].rate).toBe(500000);
    });

    it('mapListingToFormData falls back to buildDefaultPackages when dto.pricingPackages is empty array or null (legacy fallback)', () => {
      const dtoEmpty = {
        name: 'Legacy Listing No Packages',
        startPrice: 1500,
        minBookingValue: 1,
        minBookingUnit: 'MONTHS',
        pricingPackages: [],
      };
      const formDataEmpty = mapListingToFormData(dtoEmpty);
      expect(formDataEmpty.f_pricingPackages).toHaveLength(3);
      expect(formDataEmpty.f_pricingPackages[0].isBase).toBe(true);
      expect(formDataEmpty.f_pricingPackages[0].num).toBe('1');
      expect(formDataEmpty.f_pricingPackages[0].unit).toBe('months');
      expect(formDataEmpty.f_pricingPackages[0].rate).toBe(''); // blank rate forces valid entry or auto-calculation

      const dtoNull = {
        name: 'Legacy Listing Null Packages',
        startPrice: 2000,
        minBookingValue: 3,
        minBookingUnit: 'MONTHS',
        pricingPackages: null,
      };
      const formDataNull = mapListingToFormData(dtoNull);
      expect(formDataNull.f_pricingPackages).toHaveLength(3);
      expect(formDataNull.f_pricingPackages[0].isBase).toBe(true);
      expect(formDataNull.f_pricingPackages[0].num).toBe('3');
    });

    it('serializePricingPackages sends rate: null for blank base rate and throws for blank promotional rate', () => {
      const pkgsWithBlankBase = [
        { num: 1, unit: 'months', rate: '', note: 'Base', isBase: true },
        { num: 3, unit: 'months', rate: '75000', note: 'Discount', isBase: false },
      ];
      const serialized = serializePricingPackages(pkgsWithBlankBase, 1000, 1, 'months');
      expect(serialized[0].rate).toBeNull(); // triggers backend auto-rate
      expect(serialized[1].rate).toBe(75000);

      const pkgsWithBlankPromo = [
        { num: 1, unit: 'months', rate: '', note: 'Base', isBase: true },
        { num: 3, unit: 'months', rate: '', note: 'Discount Note', isBase: false },
      ];
      expect(() => serializePricingPackages(pkgsWithBlankPromo, 1000, 1, 'months')).toThrow(
        FieldFormatError,
      );
    });
  });
});
