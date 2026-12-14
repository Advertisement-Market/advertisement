package com.theadbasket.backend.common.validation;

/** Shared regex constants for Bean Validation {@code @Pattern} annotations. */
public final class ValidationPatterns {

    // Allows up to 20 chars so formatted numbers with a country code and spaces
    // (e.g. "+91 20 2222 3333") pass. Backs the required personal mobile on the
    // registration DTOs and the optional personal phone on profile update.
    public static final String PHONE = "^[0-9+\\-\\s]{10,20}$";
    public static final String PHONE_OPTIONAL = "^$|^[0-9+\\-\\s]{10,20}$";
    // Company phone: exactly 10 digits and nothing else — the national subscriber number.
    // The "+91" country code is shown in the UI only and is not stored, so no plus, spaces or
    // separators are accepted. Optional variant allows a blank value. Keep in sync with the
    // frontend telephone() validator (lib/validators.js).
    public static final String PHONE_DIGITS_OPTIONAL = "^$|^[0-9]{10}$";
    public static final String PHONE_DIGITS_MESSAGE = "Enter a valid 10-digit phone number.";
    // Matches a well-formed 6-digit Indian PIN code: a first digit of 1-9 followed by five digits (0-9)
    public static final String PINCODE = "^[1-9][0-9]{5}$";
    // Keep in sync with frontend MSG.pincode in validators.js
    public static final String PINCODE_MESSAGE = "Enter a valid 6-digit PIN code (cannot start with 0).";
    public static final String GST_OPTIONAL = "^$|^[0-9A-Za-z]{15}$";
    public static final String PAN_OPTIONAL = "^$|^[0-9A-Za-z]{10}$";
    public static final String WEBSITE_OPTIONAL = "(?i)^$|^https?://[^\\s\"'<>]+\\.[^\\s\"'<>]+$";

    // ─────────────────────────────────────────────────────────────────────────
    // Free-text format patterns (server-side hardening — see issue #114).
    // These mirror the frontend validators in frontend/src/lib/validators.js so a
    // value accepted by the browser is accepted by the server and vice-versa. They
    // run on the already-sanitized value (@SanitizeText strips markup first), and
    // length is governed separately by @Size. Each requires a leading letter or
    // alphanumeric so all-symbol garbage like "City123!@#" or "!@#$%" is rejected.
    // ─────────────────────────────────────────────────────────────────────────

    // NOTE: every charset pattern below also matches the empty string ("^$|…").
    // Presence is enforced separately by @NotBlank and length by @Size, so these
    // @Pattern constraints gate ONLY the character set. This keeps a blank required
    // field reporting the single "… is required" error (from @NotBlank) instead of
    // colliding with a format error on the same field.

    // Person / place name made only of letters, spaces and . ' - (no digits or
    // other symbols). Mirrors the frontend CITY_STATE_RE. Used for city and state.
    public static final String CITY_STATE = "^$|^[\\p{L}][\\p{L} .'\\-]*$";
    public static final String CITY_MESSAGE = "Enter a valid city name (letters, spaces, apostrophes and hyphens only).";
    public static final String STATE_MESSAGE = "Enter a valid state name (letters, spaces, apostrophes and hyphens only).";

    // A human first/last name — same character set as a city/state name.
    public static final String PERSON_NAME = "^$|^[\\p{L}][\\p{L} .'\\-]*$";
    public static final String PERSON_NAME_MESSAGE = "Enter a valid name (letters, spaces, apostrophes and hyphens only).";

    // A display/business name (billboard name, company name): must contain at
    // least one letter or digit, and may use common business punctuation. Rejects
    // all-symbol input such as "!@#$%".
    public static final String DISPLAY_NAME = "^$|^(?=.*[\\p{L}0-9])[\\p{L}0-9 &.,'()/+\\-]+$";
    public static final String DISPLAY_NAME_MESSAGE = "Enter a valid name using letters, numbers and basic punctuation.";

    // A street address line: like a display name but also allows the '#' unit marker.
    public static final String ADDRESS_LINE = "^$|^(?=.*[\\p{L}0-9])[\\p{L}0-9 #&.,'()/+\\-]+$";
    public static final String ADDRESS_LINE_MESSAGE = "Enter a valid address.";
    // Alias for optional address components (address line 2, landmark). Same charset
    // as ADDRESS_LINE; both already permit a blank value.
    public static final String ADDRESS_LINE_OPTIONAL = ADDRESS_LINE;

    // Footfall estimate, e.g. "50000", "1,50,000/day" or "~50k". Allows digits,
    // letters and a few separators; a non-blank value needs at least one alphanumeric.
    public static final String FOOTFALL_OPTIONAL = "^$|^(?=.*[\\p{L}0-9])[\\p{L}0-9 ,./+~\\-]+$";
    public static final String FOOTFALL_MESSAGE = "Enter a valid footfall estimate (numbers and units only).";

    // Strict (non-blank) charset variants — same character sets as above but WITHOUT
    // the empty alternative. Use these on PATCH fields that carry no @NotBlank yet
    // must reject a present-but-blank value (e.g. the billboard update DTO, where a
    // null means "leave unchanged" but a supplied value must be a real, valid one).
    public static final String CITY_STATE_REQUIRED = "^[\\p{L}][\\p{L} .'\\-]*$";
    public static final String DISPLAY_NAME_REQUIRED = "^(?=.*[\\p{L}0-9])[\\p{L}0-9 &.,'()/+\\-]+$";
    public static final String ADDRESS_LINE_REQUIRED = "^(?=.*[\\p{L}0-9])[\\p{L}0-9 #&.,'()/+\\-]+$";

    // Optional company registration / CIN: 7-21 alphanumerics or hyphens. Mirrors
    // the frontend COMPANY_REG_RE.
    public static final String COMPANY_REG_OPTIONAL = "^$|^[A-Za-z0-9\\-]{7,21}$";
    public static final String COMPANY_REG_MESSAGE = "Enter a valid Company Registration / CIN number (7-21 alphanumeric characters).";

    private ValidationPatterns() {
    }
}
