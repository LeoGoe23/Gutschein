require("dotenv").config();
const express = require("express");
const cors = require("cors");

const gutscheineRoute  = require("./routes/gutscheine");
const zahlungRoute     = require("./routes/zahlung");
const stripeconnect = require("./routes/stripeconnect");
const adminRoute = require("./routes/admin");
const demoAdminRoute = require("./routes/demos");
const demoCheckoutRoute = demoAdminRoute.createDemoCheckoutRouter();
const paymentWebhook = require('./routes/paymentWebhook');
const stripeFeesRoute = require('./routes/stripeFees');

const app = express();

app.use(cors());

app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '2mb' }), paymentWebhook);

// HIER LIMIT ERHÖHEN:
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

app.use("/api/gutscheine", gutscheineRoute);
app.use("/api/zahlung", zahlungRoute);
app.use("/api/stripe-fees", stripeFeesRoute);
app.use("/api/stripeconnect", stripeconnect);
app.use("/api/admin", adminRoute);
app.use("/api/admin/demos", demoAdminRoute);
app.use("/api/demo-checkout", demoCheckoutRoute);

app.get("/", (req, res) => res.send("API läuft"));

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server läuft auf 0.0.0.0:${PORT}`);
});