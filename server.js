require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const JWT_SECRET = process.env.JWT_SECRET || 'driveworth_itu_bsee26_secret_key';
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// --- AUTH MIDDLEWARE ---
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
}

// --- CORE 5-YEAR TCO MATHEMATICAL ENGINE ---
function calculateVehicleTCO(vehicle, { dailyKm = 45, petrolPrice = 265, drivingMode = 'mixed', wearRate = 0.07 }) {
  const effectiveKmpl =
    drivingMode === 'city' ? Number(vehicle.city_kmpl) :
    drivingMode === 'highway' ? Number(vehicle.highway_kmpl) :
    (Number(vehicle.city_kmpl) * 0.6 + Number(vehicle.highway_kmpl) * 0.4);

  const annualKm = dailyKm * 365;
  const totalKm5Yr = annualKm * 5;
  const totalFuelLiters = totalKm5Yr / effectiveKmpl;
  const fuelCost5Yr = Math.round(totalFuelLiters * petrolPrice);

  let maintCost5Yr = 0;
  const yearlyBreakdown = [];
  let cumulativeCash = Number(vehicle.purchase_price_pkr);

  for (let year = 1; year <= 5; year++) {
    const annualFuel = Math.round((annualKm / effectiveKmpl) * petrolPrice);
    const annualMaint = Math.round(Number(vehicle.annual_base_maint_pkr) * Math.pow(1 + wearRate, year - 1));
    maintCost5Yr += annualMaint;
    cumulativeCash += annualFuel + annualMaint;
    yearlyBreakdown.push({
      year,
      annualFuel,
      annualMaint,
      cumulativeCashOutflow: cumulativeCash
    });
  }

  const purchasePrice = Number(vehicle.purchase_price_pkr);
  const resaleValue5Yr = Math.round(purchasePrice * Math.pow(1 - Number(vehicle.annual_dep_rate), 5));
  const depreciationLoss5Yr = purchasePrice - resaleValue5Yr;

  const totalCashOutflow5Yr = purchasePrice + fuelCost5Yr + maintCost5Yr;
  const netEconomicTCO5Yr = fuelCost5Yr + maintCost5Yr + depreciationLoss5Yr;

  return {
    ...vehicle,
    metrics: {
      effectiveKmpl: Number(effectiveKmpl.toFixed(1)),
      annualKm,
      purchasePrice,
      fuelCost5Yr,
      maintCost5Yr,
      depreciationLoss5Yr,
      resaleValue5Yr,
      totalCashOutflow5Yr,
      netEconomicTCO5Yr,
      yearlyBreakdown
    }
  };
}

// --- API ROUTES ---
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', system: 'DriveWorth TCO API v1.0', authors: ['BSEE26051', 'BSEE26091'] });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, password } = req.body;
    if (!fullName || !email || !password) return res.status(400).json({ error: 'All fields required' });
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, full_name, email, role',
      [fullName, email.toLowerCase(), hash]
    );
    const user = result.rows[0];
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.status(201).json({ user, token });
  } catch (err) {
    res.status(400).json({ error: err.code === '23505' ? 'Email already registered' : err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role }, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/vehicles', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM vehicles ORDER BY purchase_price_pkr ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tco/compare', async (req, res) => {
  try {
    const { vehicleIds, dailyKm, petrolPrice, drivingMode } = req.body;
    if (!Array.isArray(vehicleIds) || vehicleIds.length < 2 || vehicleIds.length > 3) {
      return res.status(400).json({ error: 'Select 2 or 3 vehicles to compare' });
    }
    const result = await pool.query('SELECT * FROM vehicles WHERE id = ANY($1::int[])', [vehicleIds]);
    const ordered = vehicleIds.map(id => result.rows.find(v => v.id === Number(id))).filter(Boolean);
    const analyzed = ordered.map(v => calculateVehicleTCO(v, { dailyKm, petrolPrice, drivingMode }));

    const bestPick = [...analyzed].sort((a, b) => a.metrics.netEconomicTCO5Yr - b.metrics.netEconomicTCO5Yr)[0];
    res.json({ comparisons: analyzed, recommendedVehicleId: bestPick?.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/comparisons', authenticateToken, async (req, res) => {
  try {
    const { title, dailyKm, petrolPrice, drivingMode, vehicleIds } = req.body;
    const result = await pool.query(
      'INSERT INTO saved_comparisons (user_id, title, daily_km, petrol_price_pkr, driving_mode, vehicle_ids) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [req.user.id, title || 'Saved Comparison', dailyKm, petrolPrice, drivingMode, vehicleIds]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/comparisons', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM saved_comparisons WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`DriveWorth server running on http://localhost:${PORT}`));
