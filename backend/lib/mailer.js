const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  debug: false,
  logger: false,
});

transporter.verify((error) => {
  if (error) {
    console.error('=== TRANSPORTER VERBINDUNG FEHLGESCHLAGEN ===');
    console.error(error);
  } else {
    console.log('=== TRANSPORTER VERBINDUNG ERFOLGREICH ===');
    console.log('E-Mail User:', process.env.EMAIL_USER ? '✓ Gesetzt' : '✗ Nicht gesetzt');
    console.log('E-Mail Pass:', process.env.EMAIL_PASS ? '✓ Gesetzt' : '✗ Nicht gesetzt');
  }
});

module.exports = transporter;