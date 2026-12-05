// src/services/mlClient.js - asks the Python brain for a verdict
const axios = require('axios');

async function predict(features) {
  const start = Date.now();
  const { data } = await axios.post(
    `${process.env.ML_SERVICE_URL}/predict`,
    features,
    { timeout: 10000 }
  );
  return {
    label: data.label,
    confidence: data.confidence,
    responseTimeMs: Date.now() - start,
  };
}

module.exports = { predict };