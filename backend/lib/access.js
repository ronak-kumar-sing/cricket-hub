// Who may change what, and which request fields a client is allowed to set.

const isAdmin = (user) => user?.role === 'admin';

const canManageTeam = (user, team) =>
  isAdmin(user) || (user?.role === 'manager' && team?.manager_id === user.user_id);

const canManageTournament = (user, tournament) =>
  isAdmin(user) || (user?.role === 'manager' && tournament?.created_by === user.user_id);

// Copy only the listed keys, so a request body can never set ids, owners or
// results that the server is responsible for.
const pick = (source, keys) =>
  Object.fromEntries(keys.filter((key) => source?.[key] !== undefined).map((key) => [key, source[key]]));

module.exports = { isAdmin, canManageTeam, canManageTournament, pick };
