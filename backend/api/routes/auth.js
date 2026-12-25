const express = require('express');
const bcrypt = require('bcryptjs');
const { randomUUID: uuidv4 } = require('node:crypto');
const { body, validationResult } = require('express-validator');
const { User, Session } = require('../../models');
const { authenticate, generateToken } = require('../../middleware');
const { canonicalEmail, findUserByEmail } = require('../../lib/email');
const google = require('../../lib/google');

const router = express.Router();

// Admin is never self-assigned. See scripts/make-admin.js.
const SELF_ASSIGNABLE_ROLES = ['spectator', 'manager'];

// Validation middleware
const validateRegister = [
  body('email').trim().isEmail().withMessage('Invalid email address'),
  body('password').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('role').optional().isIn(SELF_ASSIGNABLE_ROLES).withMessage('Role must be spectator or manager')
];

const validateLogin = [
  body('email').trim().isEmail().withMessage('Invalid email address'),
  body('password').isString().notEmpty().withMessage('Password is required')
];

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Register
router.post('/register', validateRegister, handleValidationErrors, async (req, res) => {
  try {
    const { password, name, role: userRole = 'spectator' } = req.body;
    const email = canonicalEmail(req.body.email);

    const existing = await findUserByEmail(email);
    if (existing) {
      return res.status(400).json({ detail: 'Email already registered' });
    }

    const user_id = `user_${uuidv4().slice(0, 12)}`;
    const password_hash = await bcrypt.hash(password, 10);

    const user = new User({
      user_id,
      email,
      name,
      password_hash,
      role: userRole,
      created_at: new Date()
    });

    await user.save();
    const token = generateToken(user);

    res.json({
      access_token: token,
      token_type: 'bearer',
      user: { user_id, email, name, role: userRole, picture: null, team_id: null }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ detail: 'Email already registered' });
    }
    console.error('Register error:', error);
    res.status(500).json({ detail: 'Registration failed' });
  }
});

// Login
router.post('/login', validateLogin, handleValidationErrors, async (req, res) => {
  try {
    const { password } = req.body;
    const email = canonicalEmail(req.body.email);

    const user = await findUserByEmail(email, { anyProvider: true });
    if (!user) {
      return res.status(401).json({ detail: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash || '');
    if (!validPassword) {
      return res.status(401).json({ detail: 'Invalid credentials' });
    }

    const token = generateToken(user);

    res.json({
      access_token: token,
      token_type: 'bearer',
      user: {
        user_id: user.user_id,
        email: user.email,
        name: user.name,
        role: user.role,
        picture: user.picture,
        team_id: user.team_id
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ detail: 'Login failed' });
  }
});

// Google OAuth Callback
router.post('/google/callback', async (req, res) => {
  try {
    const { id_token } = req.body;

    const claims = await google.verifyGoogleIdToken(id_token);
    const email = canonicalEmail(claims.email);
    const { name = email, picture } = claims;

    let user = await findUserByEmail(email);

    if (user) {
      if (picture && user.picture !== picture) {
        user.picture = picture;
        await user.save();
      }
    } else {
      const user_id = `user_${uuidv4().slice(0, 12)}`;
      user = new User({
        user_id,
        email,
        name,
        picture,
        role: 'spectator',
        created_at: new Date()
      });
      await user.save();
    }

    const token = generateToken(user);

    res.json({
      access_token: token,
      token_type: 'bearer',
      user: {
        user_id: user.user_id,
        email: user.email,
        name: user.name,
        role: user.role,
        picture: user.picture,
        team_id: user.team_id
      }
    });
  } catch (error) {
    if (error.code === 'NOT_CONFIGURED') {
      console.error('Google sign-in is not configured:', error.message);
      return res.status(503).json({ detail: 'Google sign-in is not configured on the server' });
    }
    console.error('Google OAuth error:', error.message);
    res.status(401).json({ detail: 'Google sign-in failed' });
  }
});

// Get current user
router.get('/me', authenticate, (req, res) => {
  res.json({
    user_id: req.user.user_id,
    email: req.user.email,
    name: req.user.name,
    role: req.user.role,
    picture: req.user.picture,
    team_id: req.user.team_id
  });
});

// Logout
router.post('/logout', async (req, res) => {
  try {
    const session_token = req.cookies?.session_token;
    if (session_token) {
      await Session.deleteOne({ session_token });
    }
    res.clearCookie('session_token', { path: '/', sameSite: 'none', secure: true });
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Logout failed' });
  }
});

module.exports = router;
