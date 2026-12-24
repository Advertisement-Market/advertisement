package com.theadbasket.backend.arch;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/**
 * Prevents {@code java.nio.file.*} filesystem coupling outside
 * {@code com.theadbasket.backend.common.storage.local}.
 */
@AnalyzeClasses(
        packages = "com.theadbasket.backend",
        importOptions = ImportOption.DoNotIncludeTests.class)
class StorageArchitectureTest {

    @ArchTest
    static final ArchRule no_nio_file_outside_local_object_store = noClasses()
            .that()
            .resideInAnyPackage(
                    "com.theadbasket.backend.owner..",
                    "com.theadbasket.backend.advertiser..",
                    "com.theadbasket.backend.config..",
                    "com.theadbasket.backend.common.storage..")
            .and()
            .resideOutsideOfPackage("com.theadbasket.backend.common.storage.local..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("java.nio.file..");
}
