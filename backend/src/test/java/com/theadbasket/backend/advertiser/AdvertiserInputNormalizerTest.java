package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

import com.theadbasket.backend.common.exception.BadRequestException;

class AdvertiserInputNormalizerTest {

    @Test
    void allowedIndustries_matchesFrontendAdvertiserConstants() throws Exception {
        Path constantsPath = Path.of("..", "frontend", "src", "features", "advertiser", "advertiserConstants.js");
        String source = Files.readString(constantsPath);
        Matcher arrayMatcher = Pattern.compile("export const INDUSTRIES = \\[(.*?)\\];", Pattern.DOTALL).matcher(source);
        assertThat(arrayMatcher.find()).isTrue();

        Matcher itemMatcher = Pattern.compile("'([^']+)'").matcher(arrayMatcher.group(1));
        Set<String> frontendIndustries = new java.util.LinkedHashSet<>();
        while (itemMatcher.find()) {
            frontendIndustries.add(itemMatcher.group(1));
        }

        assertThat(AdvertiserInputNormalizer.ALLOWED_INDUSTRIES).isEqualTo(frontendIndustries);
    }

    @Test
    void normalizeIndustries_rejectsOutsideAllowlist() {
        assertThatThrownBy(() -> AdvertiserInputNormalizer.normalizeIndustries(List.of("Crypto")))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors()).containsKey("industries"));
    }
}
