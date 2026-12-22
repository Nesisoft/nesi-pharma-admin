import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { JWTPayload, generateTokenPair, verifyRefreshToken } from '../utils/jwt';
import {
  sendSuccess,
  sendError,
  sendUnauthorized,
} from '../utils/apiResponse';
import {
  CLEAR_LOCKOUT,
  PasswordAttempt,
  countPasswordAttempt,
  lockedMessage,
} from '../utils/signInLockout';
import { AdminUser, AuditAction } from '@prisma/client';

const WRONG_SIGN_IN = 'Invalid email or password';

// Compared with when no admin has the email, so the answer takes as long as for one who does
const nobodysHash = bcrypt.hash(randomUUID(), 12);

const tokensFor = (user: Pick<AdminUser, 'id' | 'email' | 'role' | 'tokenVersion'>) =>
  generateTokenPair({
    userId: user.id,
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

/** Audit entry for a wrong password: who was tried, not by whom (nobody is signed in) */
async function auditWrongPassword(req: Request, user: AdminUser, attempt: PasswordAttempt, what: string) {
  const locked = attempt.locksFor > 0 ? `; locked for ${attempt.locksFor} minutes` : '';
  await prisma.auditLog.create({
    data: {
      action: AuditAction.LOGIN,
      entityType: 'AdminUser',
      entityId: user.id,
      description: `${what} for ${user.email} (${attempt.failures} in a row${locked})`,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    },
  });
}

/**
 * Admin login
 */
export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      sendError(res, 'Email and password are required', 400);
      return;
    }

    // Find user by email
    const user = await prisma.adminUser.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    if (!user) {
      await bcrypt.compare(password, await nobodysHash);
      sendUnauthorized(res, WRONG_SIGN_IN);
      return;
    }

    const attempt = await countPasswordAttempt(user.id);
    if (attempt.lockedFor > 0) {
      sendError(res, lockedMessage(attempt.lockedFor), 429);
      return;
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      await auditWrongPassword(req, user, attempt, 'Failed sign-in');
      sendUnauthorized(res, WRONG_SIGN_IN);
      return;
    }

    // Said only to someone who knows the password
    if (!user.isActive) {
      sendUnauthorized(res, 'Account is disabled');
      return;
    }

    // Generate tokens
    const tokens = tokensFor(user);

    // Update last login
    await prisma.adminUser.update({
      where: { id: user.id },
      data: { lastLogin: new Date(), ...CLEAR_LOCKOUT },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        action: AuditAction.LOGIN,
        entityType: 'AdminUser',
        entityId: user.id,
        adminUserId: user.id,
        description: 'Admin user logged in',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
      ...tokens,
    }, 'Login successful');
  } catch (error) {
    console.error('Login error:', error);
    sendError(res, 'Login failed', 500);
  }
}

/**
 * Refresh access token
 */
export async function refreshToken(req: Request, res: Response): Promise<void> {
  try {
    const { refreshToken: token } = req.body;

    if (!token) {
      sendError(res, 'Refresh token is required', 400);
      return;
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch {
      sendUnauthorized(res, 'Invalid or expired refresh token');
      return;
    }

    // Verify user still exists and is active
    const user = await prisma.adminUser.findUnique({
      where: { id: decoded.userId },
    });

    if (!user || !user.isActive) {
      sendUnauthorized(res, 'User not found or inactive');
      return;
    }

    // Signed out, or the password changed, since this token was made
    if (decoded.tokenVersion !== user.tokenVersion) {
      sendUnauthorized(res, 'Your session has ended. Sign in again.');
      return;
    }

    sendSuccess(res, tokensFor(user), 'Token refreshed');
  } catch (error) {
    console.error('Refresh token error:', error);
    sendError(res, 'Token refresh failed', 500);
  }
}

/**
 * Get current user profile
 */
export async function getProfile(req: Request, res: Response): Promise<void> {
  try {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }

    const user = await prisma.adminUser.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        lastLogin: true,
        createdAt: true,
      },
    });

    if (!user) {
      sendUnauthorized(res, 'User not found');
      return;
    }

    sendSuccess(res, user);
  } catch (error) {
    console.error('Get profile error:', error);
    sendError(res, 'Failed to fetch profile', 500);
  }
}

/**
 * Update current user profile
 */
export async function updateProfile(req: Request, res: Response): Promise<void> {
  try {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }

    const { firstName, lastName } = req.body;

    const user = await prisma.adminUser.update({
      where: { id: req.user.id },
      data: {
        ...(firstName && { firstName }),
        ...(lastName && { lastName }),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
      },
    });

    sendSuccess(res, user, 'Profile updated');
  } catch (error) {
    console.error('Update profile error:', error);
    sendError(res, 'Failed to update profile', 500);
  }
}

/**
 * Change password: ends every sign-in this admin has, on any device, and
 * answers new tokens for the one that made the change
 */
export async function changePassword(req: Request, res: Response): Promise<void> {
  try {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }

    const { currentPassword, newPassword } = req.body;

    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      !currentPassword ||
      !newPassword
    ) {
      sendError(res, 'Current password and new password are required', 400);
      return;
    }

    if (newPassword.length < 8) {
      sendError(res, 'New password must be at least 8 characters', 400);
      return;
    }

    // Get user with password
    const user = await prisma.adminUser.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      sendUnauthorized(res, 'User not found');
      return;
    }

    // Counted like a sign-in: whoever holds a stolen session can't guess on here
    const attempt = await countPasswordAttempt(user.id);
    if (attempt.lockedFor > 0) {
      sendError(res, lockedMessage(attempt.lockedFor), 429);
      return;
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      await auditWrongPassword(req, user, attempt, 'Wrong current password');
      sendError(res, 'Current password is incorrect', 400);
      return;
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    const updated = await prisma.adminUser.update({
      where: { id: req.user.id },
      data: { password: hashedPassword, tokenVersion: { increment: 1 }, ...CLEAR_LOCKOUT },
    });

    // Create audit log
    await prisma.auditLog.create({
      data: {
        action: AuditAction.UPDATE,
        entityType: 'AdminUser',
        entityId: req.user.id,
        adminUserId: req.user.id,
        description: 'Password changed',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    sendSuccess(res, tokensFor(updated), 'Password changed successfully');
  } catch (error) {
    console.error('Change password error:', error);
    sendError(res, 'Failed to change password', 500);
  }
}

/**
 * Logout: ends every sign-in this admin has, on any device. Takes the refresh
 * token; one that has already ended (or none) leaves nothing to do.
 */
export async function logout(req: Request, res: Response): Promise<void> {
  try {
    let decoded: JWTPayload | null = null;
    try {
      decoded = verifyRefreshToken(req.body.refreshToken);
    } catch {
      // Not a token of ours, or expired
    }

    if (decoded) {
      // Only while the token is good: an old one must not sign the admin out again. (A token
      // without a version is -1: Prisma would take undefined as "any version")
      const ended = await prisma.adminUser.updateMany({
        where: { id: decoded.userId, tokenVersion: decoded.tokenVersion ?? -1 },
        data: { tokenVersion: { increment: 1 } },
      });

      if (ended.count > 0) {
        // Create audit log
        await prisma.auditLog.create({
          data: {
            action: AuditAction.LOGOUT,
            entityType: 'AdminUser',
            entityId: decoded.userId,
            adminUserId: decoded.userId,
            description: 'Admin user logged out',
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
          },
        });
      }
    }

    sendSuccess(res, null, 'Logged out successfully');
  } catch (error) {
    console.error('Logout error:', error);
    sendError(res, 'Logout failed', 500);
  }
}

export default {
  login,
  refreshToken,
  getProfile,
  updateProfile,
  changePassword,
  logout,
};
