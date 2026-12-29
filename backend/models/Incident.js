const mongoose = require('mongoose');

const CATEGORIES = [
  'Broken Streetlight',
  'Noise Complaint',
  'Garbage / Drainage',
  'Safety / Tanod Help',
];
const STATUSES = ['Submitted', 'In Progress', 'Resolved'];

const incidentSchema = new mongoose.Schema(
  {
    residentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    residentName: { type: String, required: true, trim: true },
    category: { type: String, required: true, enum: CATEGORIES },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, enum: STATUSES, default: 'Submitted' },
    assignedTanod: { type: String, default: 'Unassigned', trim: true, maxlength: 60 },
  },
  { timestamps: true }
);

const Incident = mongoose.model('Incident', incidentSchema);

module.exports = Incident;
module.exports.CATEGORIES = CATEGORIES;
module.exports.STATUSES = STATUSES;
