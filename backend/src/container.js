// src/container.js - the composition root.
// This is the ONLY place that decides which concrete classes are used.
// Everything else receives its dependencies through its constructor
// (Dependency Inversion), which also makes each piece easy to test with fakes.
const { MemoryCache } = require('./core/cache');
const { createEventBus } = require('./core/events');
const { createTransactionRunner } = require('./core/transaction');
const { HttpMlClient } = require('./infrastructure/HttpMlClient');

const { UserRepository } = require('./repositories/UserRepository');
const { StationRepository } = require('./repositories/StationRepository');
const { DeviceRepository } = require('./repositories/DeviceRepository');
const { InspectionRepository } = require('./repositories/InspectionRepository');
const { ReadingRepository } = require('./repositories/ReadingRepository');
const {
  ClassificationRepository, AlertRepository, LabResultRepository, EvidenceRepository,
} = require('./repositories/ResultRepositories');
const { StatsRepository, ModelRepository, AuditRepository } = require('./repositories/ReportingRepositories');

const { AuditService } = require('./services/AuditService');
const { AuthService } = require('./services/AuthService');
const { UserService } = require('./services/UserService');
const { DeviceService } = require('./services/DeviceService');
const { EvidenceService } = require('./services/EvidenceService');
const { InspectionService } = require('./services/InspectionService');
const { AlertService, LabService } = require('./services/OutcomeServices');
const { StationService, StatsService, ModelService } = require('./services/ReportingServices');

function createContainer({ pool, config }) {
  const shared = {
    config,
    cache: new MemoryCache(),
    events: createEventBus(),
    withTransaction: createTransactionRunner(pool),
    mlClient: new HttpMlClient({ baseUrl: config.mlServiceUrl }),
  };

  const repos = {
    userRepository: new UserRepository(pool),
    stationRepository: new StationRepository(pool),
    deviceRepository: new DeviceRepository(pool),
    inspectionRepository: new InspectionRepository(pool),
    readingRepository: new ReadingRepository(pool),
    classificationRepository: new ClassificationRepository(pool),
    alertRepository: new AlertRepository(pool),
    labResultRepository: new LabResultRepository(pool),
    evidenceRepository: new EvidenceRepository(pool),
    statsRepository: new StatsRepository(pool),
    modelRepository: new ModelRepository(pool),
    auditRepository: new AuditRepository(pool),
  };

  const deps = { ...shared, ...repos };
  deps.auditService = new AuditService(deps);
  deps.evidenceService = new EvidenceService(deps);

  const services = {
    auditService: deps.auditService,
    evidenceService: deps.evidenceService,
    authService: new AuthService(deps),
    userService: new UserService(deps),
    deviceService: new DeviceService(deps),
    inspectionService: new InspectionService(deps),
    alertService: new AlertService(deps),
    labService: new LabService(deps),
    stationService: new StationService(deps),
    statsService: new StatsService(deps),
    modelService: new ModelService(deps),
  };

  return { ...shared, services };
}

module.exports = { createContainer };
