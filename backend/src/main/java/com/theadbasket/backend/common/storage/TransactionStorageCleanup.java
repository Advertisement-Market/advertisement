package com.theadbasket.backend.common.storage;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Shared transaction-aware storage cleanup helpers.
 *
 * <p>Ensures replaced/deleted objects are removed only after the surrounding DB transaction
 * commits, and newly stored objects are removed if the transaction rolls back.
 */
public final class TransactionStorageCleanup {

    private TransactionStorageCleanup() {
    }

    public static void deleteAfterCommit(FileStorageService fileStorageService, String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    fileStorageService.deleteQuietly(storageKey);
                }
            });
        } else {
            fileStorageService.deleteQuietly(storageKey);
        }
    }

    public static void deleteOnRollback(FileStorageService fileStorageService, String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        fileStorageService.deleteQuietly(storageKey);
                    }
                }
            });
        }
    }
}
