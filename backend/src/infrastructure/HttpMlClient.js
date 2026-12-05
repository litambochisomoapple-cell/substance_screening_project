// src/infrastructure/HttpMlClient.js - talks to the Python FastAPI service.
// Services depend only on the shape { predict, info, health }, so a different
// model server (or a fake in tests) can be swapped in (Liskov / Dependency Inversion).
const axios = require('axios');

class HttpMlClient {
  constructor({ baseUrl, timeoutMs = 10000, http = axios }) {
    this.http = http.create({ baseURL: baseUrl, timeout: timeoutMs });
  }

  async predict(features) {
    const start = Date.now();
    const { data } = await this.http.post('/predict', features);
    return {
      label: data.label,
      confidence: Number(data.confidence),
      responseTimeMs: Date.now() - start,
    };
  }

  async info() {
    const { data } = await this.http.get('/model-info');
    return data;
  }

  async health() {
    const { data } = await this.http.get('/health', { timeout: 2000 });
    return data;
  }
}

module.exports = { HttpMlClient };
