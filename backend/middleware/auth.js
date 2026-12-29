const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Please log in first. No access token was provided.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
    }
    return res.status(401).json({ message: 'Your login is not valid. Please log in again.' });
  }

  // Load the account fresh so deleted accounts or changed roles take effect immediately.
  let user;
  try {
    user = await User.findById(payload.id);
  } catch (err) {
    return next(err);
  }
  if (!user) {
    return res.status(401).json({ message: 'This account no longer exists. Please log in again.' });
  }

  req.user = { id: user._id.toString(), role: user.role, fullName: user.fullName, purok: user.purok };
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to do this.' });
    }
    next();
  };
}

module.exports = { auth, requireRole };
