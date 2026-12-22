import { Router, Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';
import { authenticateUser, extractToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const signupSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const loginSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

/**
 * Helper to set auth cookie
 */
function setAuthCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie('auth_token', token, {
    httpOnly: false, // Accessible to client-side for hybrid cookie + header transport
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

/**
 * POST /api/auth/signup
 * Create a new user account and authenticated session
 */
router.post('/signup', validateBody(signupSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AuthService.register(req.body);
    setAuthCookie(res, result.token, new Date(result.expiresAt));

    res.status(201).json({
      success: true,
      message: 'Account created successfully. Welcome to TrustLayer!',
      data: result,
    });
  } catch (err: any) {
    if (err.status) {
      return res.status(err.status).json({
        error: {
          code: err.code || 'SIGNUP_FAILED',
          message: err.message,
        },
      });
    }
    next(err);
  }
});

/**
 * POST /api/auth/login
 * Authenticate existing user and establish session
 */
router.post('/login', validateBody(loginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AuthService.login(req.body);
    setAuthCookie(res, result.token, new Date(result.expiresAt));

    res.json({
      success: true,
      message: 'Successfully signed in.',
      data: result,
    });
  } catch (err: any) {
    if (err.status) {
      return res.status(err.status).json({
        error: {
          code: err.code || 'LOGIN_FAILED',
          message: err.message,
        },
      });
    }
    next(err);
  }
});

/**
 * POST /api/auth/logout
 * Invalidate current session and clear cookie
 */
router.post('/logout', async (req: Request, res: Response) => {
  const token = extractToken(req);
  if (token) {
    await AuthService.logout(token);
  }

  res.clearCookie('auth_token', { path: '/' });
  res.json({
    success: true,
    message: 'Signed out successfully.',
  });
});

/**
 * GET /api/auth/me
 * Returns current authenticated user profile
 */
router.get('/me', authenticateUser, async (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

/**
 * POST /api/auth/forgot-password
 * Triggers password reset email / token flow
 */
router.post('/forgot-password', validateBody(forgotPasswordSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AuthService.requestPasswordReset(req.body.email);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/reset-password
 * Verifies reset token and updates password
 */
router.post('/reset-password', validateBody(resetPasswordSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await AuthService.resetPassword(req.body.token, req.body.newPassword);
    res.json({
      success: true,
      data: result,
    });
  } catch (err: any) {
    if (err.status) {
      return res.status(err.status).json({
        error: {
          code: err.code || 'RESET_FAILED',
          message: err.message,
        },
      });
    }
    next(err);
  }
});

/**
 * GET /api/auth/google
 * Initiates Google OAuth 2.0 authorization code flow.
 */
router.get('/google', (req: Request, res: Response) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

  if (!clientId || !clientSecret) {
    return res.redirect(`${frontendUrl}/login?error=google_oauth_not_configured`);
  }

  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('google_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const apiUrl = process.env.API_URL || `${req.protocol}://${req.get('host')}`;
  const redirectUri = `${apiUrl}/api/auth/google/callback`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('prompt', 'select_account');

  return res.redirect(authUrl.toString());
});

/**
 * GET /api/auth/google/callback
 * Exchanges Google OAuth code for user profile and creates a LEO session.
 */
router.get('/google/callback', async (req: Request, res: Response) => {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  try {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const cookieHeader = req.headers.cookie || '';
    const stateCookie = cookieHeader
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith('google_oauth_state='))
      ?.split('=')[1];

    if (!code || !state || !stateCookie || state !== stateCookie) {
      return res.redirect(`${frontendUrl}/login?error=google_oauth_state_invalid`);
    }

    if (!clientId || !clientSecret) {
      return res.redirect(`${frontendUrl}/login?error=google_oauth_not_configured`);
    }

    const apiUrl = process.env.API_URL || `${req.protocol}://${req.get('host')}`;
    const redirectUri = `${apiUrl}/api/auth/google/callback`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect(`${frontendUrl}/login?error=google_token_exchange_failed`);
    }

    const tokenData: any = await tokenRes.json();
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      return res.redirect(`${frontendUrl}/login?error=google_userinfo_failed`);
    }

    const profile: any = await userRes.json();
    if (!profile?.email) {
      return res.redirect(`${frontendUrl}/login?error=google_email_missing`);
    }

    const result = await AuthService.loginOrCreateGoogleUser({
      email: profile.email,
      name: profile.name || profile.email.split('@')[0],
    });

    setAuthCookie(res, result.token, new Date(result.expiresAt));
    return res.redirect(`${frontendUrl}/dashboard?token=${encodeURIComponent(result.token)}`);
  } catch {
    return res.redirect(`${frontendUrl}/login?error=google_oauth_failed`);
  }
});

export const authRouter = router;
