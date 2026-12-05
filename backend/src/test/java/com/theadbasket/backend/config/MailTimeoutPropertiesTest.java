package com.theadbasket.backend.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Properties;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

/**
 * Guards a config bug that YAML indentation makes easy to reintroduce: Jakarta Mail's
 * {@code SMTPTransport} only honours {@code mail.smtp.*} keys, so the connect/read/write timeouts
 * must sit under {@code spring.mail.properties.mail.smtp.*}. Nesting them one level up (under
 * {@code mail.*}) silently leaves socket timeouts unbounded and can hang executor threads on an
 * unreachable host. This parses the real {@code application.yml} and asserts the keys are nested
 * correctly — no Spring context required.
 */
class MailTimeoutPropertiesTest {

    private static Properties applicationYaml() {
        YamlPropertiesFactoryBean factory = new YamlPropertiesFactoryBean();
        factory.setResources(new ClassPathResource("application.yml"));
        Properties props = factory.getObject();
        assertThat(props).as("application.yml should load").isNotNull();
        return props;
    }

    @Test
    void smtpTimeoutsAreNestedUnderMailSmtp() {
        Properties props = applicationYaml();

        assertThat(props.getProperty("spring.mail.properties.mail.smtp.connectiontimeout")).isEqualTo("5000");
        assertThat(props.getProperty("spring.mail.properties.mail.smtp.timeout")).isEqualTo("5000");
        assertThat(props.getProperty("spring.mail.properties.mail.smtp.writetimeout")).isEqualTo("5000");
    }

    @Test
    void smtpTimeoutsAreNotLeftUnderMail() {
        Properties props = applicationYaml();

        // The buggy placement (mail.* instead of mail.smtp.*), which Jakarta Mail ignores.
        assertThat(props.getProperty("spring.mail.properties.mail.connectiontimeout")).isNull();
        assertThat(props.getProperty("spring.mail.properties.mail.timeout")).isNull();
        assertThat(props.getProperty("spring.mail.properties.mail.writetimeout")).isNull();
    }
}
