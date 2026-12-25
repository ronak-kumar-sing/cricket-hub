const jwt = require('jsonwebtoken');
const { User, Session } = require('./models');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  // A built-in fallback secret would let anyone who reads this repository sign
  // their own admin token.
  throw new Error('JWT_SECRET is not set. Add it to the environment before starting the server.');
}

// Resolve a token to a user, or null. Accepts a JWT or a stored session token.
const findUserByToken = async (token) => {
  if (!token) return null;

  let userId;
  try {
    userId = jwt.verify(token, JWT_SECRET).user_id;
  } catch (jwtError) {
    const session = await Session.findOne({ session_token: String(token) });
    if (!session || new Date(session.expires_at) < new Date()) return null;
    userId = session.user_id;
  }

  const user = await User.findOne({ user_id: userId }).select('-_id -__v -password_hash');
  return user ? user.toObject() : null;
};

const tokenFrom = (req) => {
  if (req.cookies?.session_token) return req.cookies.session_token;
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.split(' ')[1] : null;
};

// Middleware to authenticate user
const authenticate = async (req, res, next) => {
  try {
    const token = tokenFrom(req);
    if (!token) {
      return res.status(401).json({ detail: 'Not authenticated' });
    }
    const user = await findUserByToken(token);
    if (!user) {
      return res.status(401).json({ detail: 'Invalid or expired session' });
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth error:', error);
    res.status(401).json({ detail: 'Authentication failed' });
  }
};

// For public routes that show a little more to a signed-in user.
const optionalAuthenticate = async (req, res, next) => {
  try {
    req.user = (await findUserByToken(tokenFrom(req))) || undefined;
  } catch (error) {
    console.error('Auth error:', error);
  }
  next();
};

// Middleware to require admin role
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ detail: 'Admin access required' });
  }
  next();
};

// Middleware to require manager or admin role (removed player from here)
const requireManagerOrAdmin = (req, res, next) => {
  if (!['admin', 'manager'].includes(req.user?.role)) {
    return res.status(403).json({ detail: 'Manager or Admin access required' });
  }
  next();
};

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { user_id: user.user_id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRATION || '24h' }
  );
};

module.exports = {
  authenticate,
  optionalAuthenticate,
  findUserByToken,
  requireAdmin,
  requireManagerOrAdmin,
  generateToken
};
