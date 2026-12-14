package com.theadbasket.backend.common.validation;

import com.theadbasket.backend.common.util.TextUtil;

import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/**
 * Jackson 3 deserializer that sanitizes string input by stripping HTML/XML tags,
 * disarming unclosed markup markers, and removing invisible Unicode code points.
 *
 * <p>Preserves empty string {@code ""} (rather than converting to {@code null})
 * so that PATCH clearing semantics are preserved for optional fields.
 */
public class SanitizingTextDeserializer extends ValueDeserializer<String> {

    @Override
    public String deserialize(JsonParser p, DeserializationContext ctxt) throws JacksonException {
        String raw = p.getValueAsString();
        return TextUtil.sanitizeText(raw);
    }
}
