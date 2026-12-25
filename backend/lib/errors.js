// Turn a caught error into a response. Bad input from the client is a 400,
// everything else is logged and reported as a 500.
const sendError = (res, error, fallback) => {
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ detail: error.message });
  }
  console.error(`${fallback}:`, error);
  return res.status(500).json({ detail: fallback });
};

module.exports = { sendError };
