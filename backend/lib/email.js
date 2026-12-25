const validator = require('validator');
const { User } = require('../models');

const canonicalEmail = (email) => String(email).trim().toLowerCase();

const isGmail = (email) => /@(gmail|googlemail)\.com$/.test(email);

// Accounts created by earlier versions were saved in validator's "normalised"
// form, which removes the dots from Gmail addresses. Look for the address as
// typed first, then for the old form. Pass { anyProvider: true } only when a
// password is checked afterwards.
const findUserByEmail = async (email, { anyProvider = false } = {}) => {
  const exact = await User.findOne({ email });
  if (exact || !(anyProvider || isGmail(email))) return exact;

  const legacy = validator.normalizeEmail(email);
  return legacy && legacy !== email ? User.findOne({ email: legacy }) : null;
};

module.exports = { canonicalEmail, findUserByEmail };
