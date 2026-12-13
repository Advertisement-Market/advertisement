package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.config.JpaConfig;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;

@DataJpaTest
@Import(JpaConfig.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
class AdvertiserProfileRepositoryTest {

    @Autowired
    private AdvertiserProfileRepository repository;

    @Autowired
    private TestEntityManager em;

    private User user1;
    private User user2;

    @BeforeEach
    void setUp() {
        user1 = em.persistAndFlush(
                new User("Aarav", "Mehta", "adv1@example.com", "pass", "9876543210", Role.ADVERTISER));
        user2 = em.persistAndFlush(
                new User("Diya", "Rao", "adv2@example.com", "pass", "9876543211", Role.ADVERTISER));

        AdvertiserProfile p1 = new AdvertiserProfile();
        p1.setUser(user1);
        p1.setCompanyName("Nimbus Foods");
        p1.setBusinessType("Corporate");
        p1.setGstNumber("27AABCN1234F1Z5");
        p1.setContactDesignation("Director");
        p1.setContactEmail("contact@nimbus.in");
        p1.setAddress(Address.of("Plot 42", "Vashi", "Near Mall", "Navi Mumbai", "Maharashtra", "400703"));
        p1.setIndustries(List.of("FMCG", "Retail"));
        em.persistAndFlush(p1);

        AdvertiserProfile p2 = new AdvertiserProfile();
        p2.setUser(user2);
        p2.setCompanyName("Solaris Tech");
        p2.setBusinessType("Startup");
        p2.setGstNumber(null);
        p2.setContactDesignation("Founder");
        p2.setContactEmail("hello@solaris.in");
        p2.setAddress(Address.of("100 MG Road", null, null, "Bengaluru", "Karnataka", "560001"));
        p2.setIndustries(List.of("Technology"));
        em.persistAndFlush(p2);

        em.clear();
    }

    @Test
    void findByUserId_loadsUserAddressAndIndustriesWithoutLazyInit() {
        Optional<AdvertiserProfile> found = repository.findByUserId(user1.getId());
        em.clear();

        assertThat(found).isPresent();
        AdvertiserProfile profile = found.get();
        assertThat(profile.getUser().getEmail()).isEqualTo("adv1@example.com");
        assertThat(profile.getAddress().getCity()).isEqualTo("Navi Mumbai");
        assertThat(profile.getIndustries()).containsExactly("FMCG", "Retail");
    }

    @Test
    void existsByGstNumberAndUserIdNot_handlesMatchAndSelfExclusion() {
        assertThat(repository.existsByGstNumberAndUserIdNot("27AABCN1234F1Z5", user2.getId())).isTrue();
        assertThat(repository.existsByGstNumberAndUserIdNot("27AABCN1234F1Z5", user1.getId())).isFalse();
        assertThat(repository.existsByGstNumberAndUserIdNot("29AABCO5678G1Z9", user1.getId())).isFalse();
    }
}
