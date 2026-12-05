package com.theadbasket.backend.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.config.AuthPolicyProperties;
import com.theadbasket.backend.config.PasswordResetProperties;
import com.theadbasket.backend.email.EmailService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

/** Unit tests for {@link PasswordResetService} using Mockito (no Spring context). */
@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private EmailService emailService;

    private PasswordResetService service;

    @BeforeEach
    void setUp() {
        // A real AuthService is used only for its password-policy check (validateNewPassword),
        // which depends on AuthPolicyProperties alone — the other collaborators are unused here.
        AuthService authService = new AuthService(null, null, null, null, null, null,
                new AuthPolicyProperties(8, 72, Role.MEMBER), null, null);
        service = new PasswordResetService(userRepository, passwordEncoder, refreshTokenService,
                emailService, authService, new PasswordResetProperties("123456"));
    }

    private static User enabledUser() {
        User user = new User("Jane", "Doe", "jane@example.com", "oldHash", null, Role.MEMBER);
        return user;
    }

    @Test
    void requestReset_sendsCodeEmail_whenAccountExists() {
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(enabledUser()));

        service.requestReset("  Jane@Example.com  ");

        verify(emailService).sendHtmlEmail(eq("jane@example.com"), anyString(), contains("123456"));
    }

    @Test
    void requestReset_sendsNothing_whenAccountMissing() {
        when(userRepository.findByEmailIgnoreCase("ghost@example.com")).thenReturn(Optional.empty());

        service.requestReset("ghost@example.com");

        verifyNoInteractions(emailService);
    }

    @Test
    void requestReset_sendsNothing_whenAccountDisabled() {
        User disabled = enabledUser();
        disabled.setEnabled(false);
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(disabled));

        service.requestReset("jane@example.com");

        verifyNoInteractions(emailService);
    }

    @Test
    void resetPassword_setsNewPassword_andRevokesSessions_onValidCode() {
        User user = enabledUser();
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("newPassword1")).thenReturn("newHash");

        service.resetPassword("Jane@Example.com", "123456", "newPassword1");

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getPassword()).isEqualTo("newHash");
        verify(refreshTokenService).revokeAllForUser(user.getId());
    }

    @Test
    void resetPassword_rejectsWrongCode_withoutTouchingAccount() {
        assertThatThrownBy(() -> service.resetPassword("jane@example.com", "000000", "newPassword1"))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.RESET_CODE_INVALID);

        verify(userRepository, never()).save(any());
        verify(refreshTokenService, never()).revokeAllForUser(anyLong());
        verifyNoInteractions(passwordEncoder);
    }

    @Test
    void resetPassword_returnsGenericError_whenAccountMissing_evenWithValidCode() {
        when(userRepository.findByEmailIgnoreCase("ghost@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.resetPassword("ghost@example.com", "123456", "newPassword1"))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.RESET_CODE_INVALID);

        verify(userRepository, never()).save(any());
    }

    @Test
    void resetPassword_enforcesPasswordPolicy_onValidCode() {
        assertThatThrownBy(() -> service.resetPassword("jane@example.com", "123456", "short"))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.PASSWORD_LENGTH);

        verify(userRepository, never()).save(any());
        verifyNoInteractions(passwordEncoder);
    }
}
