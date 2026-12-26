package com.theadbasket.backend.billboard;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.theadbasket.backend.availability.AvailabilityBlockType;
import com.theadbasket.backend.availability.BillboardAvailabilityBlock;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardStatus;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

/**
 * Dynamic JPA {@link Specification} for public marketplace billboard browsing.
 * Always restricts results to {@link BillboardStatus#ACTIVE}.
 */
public final class BillboardBrowseSpecification {

    private BillboardBrowseSpecification() {
    }

    public static Specification<BillboardListing> matching(
            String query,
            String city,
            BillboardType type,
            TrafficType trafficType,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            LocalDate availableFrom,
            LocalDate availableTo,
            Instant now) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("status"), BillboardStatus.ACTIVE));

            Join<BillboardListing, Address> addressJoin = resolveAddressJoin(root, criteriaQuery.getResultType());

            if (query != null && !query.isBlank()) {
                String pattern = toLikePattern(query);
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), pattern, '\\'),
                        cb.like(cb.lower(addressJoin.get("city")), pattern, '\\'),
                        cb.like(cb.lower(cb.coalesce(addressJoin.get("landmark"), "")), pattern, '\\'),
                        cb.like(cb.lower(addressJoin.get("line1")), pattern, '\\')
                ));
            }

            if (city != null && !city.isBlank()) {
                predicates.add(cb.equal(
                        cb.lower(cb.trim(addressJoin.get("city"))),
                        city.trim().toLowerCase(Locale.ROOT)
                ));
            }

            if (type != null) {
                predicates.add(cb.equal(root.get("type"), type));
            }

            if (trafficType != null) {
                predicates.add(cb.equal(root.get("trafficType"), trafficType));
            }

            if (minPrice != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("startPrice"), minPrice));
            }

            if (maxPrice != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("startPrice"), maxPrice));
            }

            if (availableFrom != null && availableTo != null) {
                Subquery<Integer> conflict = criteriaQuery.subquery(Integer.class);
                Root<BillboardAvailabilityBlock> block = conflict.from(BillboardAvailabilityBlock.class);
                Predicate activeHoldOrBlock = cb.or(
                        cb.notEqual(block.get("blockType"), AvailabilityBlockType.BOOKING_HOLD),
                        cb.and(
                                cb.isNotNull(block.get("expiryTs")),
                                cb.greaterThan(block.get("expiryTs"), now)
                        )
                );
                conflict.select(cb.literal(1)).where(
                        cb.equal(block.get("billboardId"), root.get("id")),
                        cb.lessThanOrEqualTo(block.get("startDate"), availableTo),
                        cb.greaterThanOrEqualTo(block.get("endDate"), availableFrom),
                        activeHoldOrBlock
                );
                predicates.add(cb.not(cb.exists(conflict)));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    @SuppressWarnings("unchecked")
    private static Join<BillboardListing, Address> resolveAddressJoin(
            Root<BillboardListing> root, Class<?> resultType) {
        if (resultType != Long.class && resultType != long.class) {
            return (Join<BillboardListing, Address>) (Object) root.fetch("address", JoinType.INNER);
        }
        return root.join("address", JoinType.INNER);
    }

    static String toLikePattern(String query) {
        String escaped = query.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
