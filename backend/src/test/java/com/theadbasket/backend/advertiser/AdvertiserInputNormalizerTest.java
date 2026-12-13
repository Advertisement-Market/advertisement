package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;

import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.lov.LovOption;
import com.theadbasket.backend.lov.LovService;

class AdvertiserInputNormalizerTest {

    private LovService lovService;

    @BeforeEach
    void setUp() {
        ResourceBundleMessageSource messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        lovService = new LovService(messages);
    }

    @Test
    void lovIndustriesAndBusinessTypes_matchFrontendAdvertiserConstants() throws Exception {
        Path constantsPath = Path.of("..", "frontend", "src", "features", "advertiser", "advertiserConstants.js");
        String source = Files.readString(constantsPath);

        Matcher indMatcher = Pattern.compile("export const INDUSTRIES = \\[(.*?)\\];", Pattern.DOTALL).matcher(source);
        assertThat(indMatcher.find()).isTrue();
        Set<String> frontendIndustries = extractQuotedStrings(indMatcher.group(1));

        Set<String> lovIndustries = new LinkedHashSet<>(
                lovService.advertiserIndustries().stream().map(LovOption::label).toList());
        assertThat(lovIndustries).isEqualTo(frontendIndustries);

        Matcher btMatcher = Pattern.compile("export const BUSINESS_TYPES = \\[(.*?)\\]\\.map", Pattern.DOTALL).matcher(source);
        assertThat(btMatcher.find()).isTrue();
        Set<String> frontendBusinessTypes = extractQuotedStrings(btMatcher.group(1));
        frontendBusinessTypes.remove("Select business type");

        Set<String> lovBusinessTypes = new LinkedHashSet<>(
                lovService.advertiserBusinessTypes().stream().map(LovOption::label).toList());
        assertThat(lovBusinessTypes).isEqualTo(frontendBusinessTypes);
    }

    @Test
    void resolveAdvertiserLovs_acceptsCodesAndLabelsAndRejectsUnknown() {
        assertThat(lovService.resolveAdvertiserBusinessType("CORPORATE")).isEqualTo("Corporate");
        assertThat(lovService.resolveAdvertiserBusinessType("corporate")).isEqualTo("Corporate");
        assertThat(lovService.resolveAdvertiserIndustries(List.of("REAL_ESTATE", "fmcg")))
                .containsExactly("Real Estate", "FMCG");

        assertThatThrownBy(() -> lovService.resolveAdvertiserBusinessType("InvalidType"))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors()).containsKey("businessType"));

        assertThatThrownBy(() -> lovService.resolveAdvertiserIndustries(List.of("Crypto")))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors()).containsKey("industries"));
    }

    private static Set<String> extractQuotedStrings(String block) {
        Matcher m = Pattern.compile("'([^']+)'").matcher(block);
        Set<String> out = new LinkedHashSet<>();
        while (m.find()) {
            out.add(m.group(1));
        }
        return out;
    }
}
