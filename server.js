require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Allows large photos
app.use(express.static(path.join(__dirname, 'public'))); // Serves your Admin Panel

// --- 1. CONNECT TO DATABASE ---
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("Connected to Azure Cosmos DB"))
  .catch(err => console.error("DB Error:", err));

// --- 2. DEFINE DATA MODELS ---
const AuditSchema = new mongoose.Schema({
  outletName: String,
  city: String,
  zone: String,
  date: String,
  batches: Array,
  defects: Array,
  images: Array
});
const Audit = mongoose.model('Audit', AuditSchema);

const UserSchema = new mongoose.Schema({
  username: String, password: String, role: String, name: String
});
const User = mongoose.model('User', UserSchema);

// --- 3. API ROUTES (For Mobile App) ---

// Login API
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  // Simple check (In production, use encryption)
  const user = await User.findOne({ username, password });
  if (user) {
    res.json({ status: 'success', user: { name: user.name, role: user.role } });
  } else {
    res.status(401).json({ status: 'error', message: 'Invalid credentials' });
  }
});

// Sync Audit API
app.post('/api/audits/sync', async (req, res) => {
  try {
    const { rows, images } = req.body;
    
    // Convert Excel-style rows to Database Object
    const newAudit = new Audit({
      outletName: rows[0]?.[4] || "Unknown",
      city: rows[0]?.[0],
      zone: rows[0]?.[1],
      date: new Date().toISOString(),
      batches: rows.map(r => ({ batchNo: r[11], sku: r[7], defects: r[17] })),
      defects: rows.filter(r => parseInt(r[17]) > 0),
      images: images
    });

    await newAudit.save();
    res.json({ status: "success", message: "Saved to Azure" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: "error", message: error.message });
  }
});

// Get Audits API (For Admin Web Dashboard)
app.get('/api/audits', async (req, res) => {
  const data = await Audit.find().sort({ _id: -1 });
  // Convert DB objects back to "Flat" structure for your Dashboard Table
  const flatData = data.map(d => ({
    City: d.city,
    Zone: d.zone,
    "Outlet Name": d.outletName,
    "Survey Date": d.date.split('T')[0],
    "Defect (Cr.+Ma.)": d.defects.length,
    "Sample Checked": d.batches.length
    // Add other fields mapping if needed
  }));
  res.json(flatData);
});

// --- 4. SERVE WEB APP ---
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));