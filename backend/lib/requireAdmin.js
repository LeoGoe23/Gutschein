const { getFirebaseAdmin } = require('./firebaseAdmin');

function authError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

async function verifyAdminToken(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';

  if (!token) throw authError('Nicht autorisiert: Token fehlt.', 401);

  try {
    const admin = getFirebaseAdmin();
    const decodedToken = await admin.auth().verifyIdToken(token);
    const requesterDoc = await admin.firestore().collection('users').doc(decodedToken.uid).get();
    const requesterData = requesterDoc.exists ? requesterDoc.data() : null;

    if (!requesterData || requesterData.isAdmin !== true) {
      throw authError('Nicht erlaubt: Admin-Rechte erforderlich.', 403);
    }

    return decodedToken.uid;
  } catch (error) {
    if (error.statusCode) throw error;
    throw authError('Ungültiges oder abgelaufenes Token.', 401);
  }
}

function requireAdmin(req, res, next) {
  verifyAdminToken(req)
    .then((uid) => {
      req.requesterUid = uid;
      next();
    })
    .catch((error) => {
      if (error.statusCode === 403) {
        return res.status(403).json({ error: error.message });
      }
      return res.status(401).json({ error: error.message });
    });
}

module.exports = { requireAdmin, verifyAdminToken };