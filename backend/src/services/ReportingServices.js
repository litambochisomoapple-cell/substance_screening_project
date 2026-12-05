// Read models for the dashboard. All of them are cached; domain events clear the cache.
const { Unavailable, NotFound } = require('../core/errors');
const { EVENTS } = require('../core/events');

const TTL = {
  stations: 10 * 60 * 1000,
  stats: 15 * 1000,
  evaluation: 60 * 1000,
  training: 5 * 60 * 1000,
};

class StationService {
  constructor({ stationRepository, cache }) {
    this.stations = stationRepository;
    this.cache = cache;
  }

  list() {
    return this.cache.wrap('stations:all', TTL.stations, () => this.stations.list());
  }
}

class StatsService {
  constructor({ statsRepository, deviceRepository, cache }) {
    this.stats = statsRepository;
    this.devices = deviceRepository;
    this.cache = cache;
  }

  overview() {
    return this.cache.wrap('stats:overview', TTL.stats, async () => {
      const [counters, devicesOnline, perDay, perCategory, perStation, recentAlerts] = await Promise.all([
        this.stats.counters(),
        this.devices.countOnline(),
        this.stats.perDay(30),
        this.stats.perCategory(),
        this.stats.perStation(),
        this.stats.recentAlerts(6),
      ]);
      return {
        ...counters,
        devices_online: devicesOnline,
        inspections_per_day: perDay.map((r) => ({
          day: r.day, total: Number(r.total), suspicious: Number(r.suspicious), normal: Number(r.normal),
        })),
        inspections_per_category: perCategory.map((r) => ({ item_category: r.item_category, n: Number(r.n) })),
        inspections_per_station: perStation.map((r) => ({
          station: r.station, total: Number(r.total), suspicious: Number(r.suspicious),
        })),
        recent_alerts: recentAlerts,
        generated_at: new Date().toISOString(),
      };
    });
  }
}

const ratio = (a, b) => (b ? Number((a / b).toFixed(4)) : null);

class ModelService {
  constructor({ modelRepository, mlClient, auditService, cache, events }) {
    this.models = modelRepository;
    this.ml = mlClient;
    this.audit = auditService;
    this.cache = cache;
    this.events = events;
  }

  // Field evaluation: model verdicts compared with lab results (Objective 4).
  evaluation() {
    return this.cache.wrap('models:evaluation', TTL.evaluation, async () => {
      const [rows, models] = await Promise.all([this.models.evaluation(), this.models.list()]);
      const evaluation = rows.map((r) => {
        const tp = Number(r.true_positives); const fp = Number(r.false_positives);
        const tn = Number(r.true_negatives); const fn = Number(r.false_negatives);
        const total = tp + fp + tn + fn;
        const precision = ratio(tp, tp + fp);
        const recall = ratio(tp, tp + fn);
        return {
          model_id: r.model_id, name: r.name, version: r.version,
          samples: total, tp, fp, tn, fn,
          accuracy: ratio(tp + tn, total),
          precision,
          recall,
          f1: precision && recall ? Number(((2 * precision * recall) / (precision + recall)).toFixed(4)) : null,
          false_positive_rate: ratio(fp, fp + tn),
          avg_response_ms: r.avg_response_ms === null ? null : Number(r.avg_response_ms),
        };
      });
      return { evaluation, models };
    });
  }

  // Offline training results reported by the ML service (train.py -> metrics.json).
  training() {
    return this.cache.wrap('models:training', TTL.training, async () => {
      try {
        return await this.ml.info();
      } catch (err) {
        throw Unavailable('ML service is not reachable, so training metrics cannot be shown');
      }
    });
  }

  async health() {
    try {
      return await this.ml.health();
    } catch {
      return { status: 'down' };
    }
  }

  // Copies the winning model's training metrics into the active ml_models row.
  async syncActiveFromService(actor) {
    const active = await this.models.findActive();
    if (!active) throw NotFound('No active model row in ml_models');
    this.cache.invalidate('models:training');
    const info = await this.training();
    const best = (info.results || []).find((r) => r.name === info.best);
    if (!best) throw Unavailable('ML service did not report a best model');

    await this.models.updateMetrics(active.id, {
      algorithm: best.name,
      accuracy: best.accuracy,
      precision_score: best.precision,
      recall_score: best.recall,
      f1_score: best.f1,
      false_positive_rate: best.fpr,
      training_samples: info.training_samples,
      file_path: 'ml-service/model.joblib',
    });
    await this.audit.record(actor, 'SYNC_MODEL_METRICS', 'ml_model', active.id);
    this.events.emit(EVENTS.MODEL_CHANGED, { id: active.id });
    return { model_id: active.id, algorithm: best.name };
  }
}

module.exports = { StationService, StatsService, ModelService, TTL };
