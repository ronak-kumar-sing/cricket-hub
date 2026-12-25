const { OAuth2Client } = require('google-auth-library');

const client = new OAuth2Client();

// Returns the token's claims only if Google signed it, it has not expired, it
// was issued for this app, and Google has verified the email address.
const verifyGoogleIdToken = async (idToken) => {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) {
    const error = new Error('GOOGLE_CLIENT_ID is not set');
    error.code = 'NOT_CONFIGURED';
    throw error;
  }

  const ticket = await client.verifyIdToken({ idToken, audience });
  const claims = ticket.getPayload();
  if (!claims?.email || !claims.email_verified) {
    throw new Error('Google account email is not verified');
  }
  return claims;
};

module.exports = { client, verifyGoogleIdToken };
