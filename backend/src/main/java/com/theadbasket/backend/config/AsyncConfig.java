package com.theadbasket.backend.config;

import java.util.concurrent.Executor;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/**
 * Enables Spring's {@code @Async} support and defines a dedicated, bounded executor for
 * outbound email so a slow or unreachable SMTP host never blocks request threads.
 *
 * <p>The pool is intentionally small with a bounded queue: email is best-effort and must
 * not accumulate unbounded work. When the queue is full the submitting thread runs the
 * task itself ({@link ThreadPoolTaskExecutor#setRejectedExecutionHandler}'s
 * caller-runs policy), applying natural back-pressure instead of dropping mail silently.
 */
@Configuration
@EnableAsync
public class AsyncConfig {

    /** Executor backing {@code @Async("emailTaskExecutor")} email dispatch. */
    @Bean(name = "emailTaskExecutor")
    public Executor emailTaskExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(5);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("email-");
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(10);
        // Full queue -> run on the caller thread (back-pressure) rather than reject.
        executor.setRejectedExecutionHandler(new java.util.concurrent.ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }
}
