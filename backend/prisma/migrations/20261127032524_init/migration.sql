-- Migración inicial (B4).
-- Ajuste manual: Prisma 7.10.1 escribe sin comillas el valor por defecto de las columnas Json en
-- SQLite (corchetes o llaves sueltos), que SQLite rechaza. Se corrigieron a '[]' y '{}' entre
-- comillas simples. Ver backend/prisma/README.md.

-- CreateTable
CREATE TABLE "Area" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Zone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Zone_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "horaInicio" TEXT NOT NULL,
    "horaFin" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "zonaId" TEXT NOT NULL,
    "turnoId" TEXT NOT NULL,
    CONSTRAINT "Room_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "Zone" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Room_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Shift" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "qrToken" TEXT,
    "rol" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "areaId" TEXT,
    "roomId" TEXT,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" DATETIME NOT NULL,
    CONSTRAINT "User_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Profile" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "ttsRate" REAL NOT NULL DEFAULT 1,
    "ttsVolume" REAL NOT NULL DEFAULT 1,
    "zonaHabitualId" TEXT,
    "turnoId" TEXT,
    "modoSilencio" BOOLEAN NOT NULL DEFAULT false,
    "tema" TEXT NOT NULL DEFAULT 'oscuro',
    "adaptarEmocion" BOOLEAN NOT NULL DEFAULT true,
    "anonimoPorDefecto" BOOLEAN NOT NULL DEFAULT false,
    "palabrasPorMinuto" REAL,
    "racha" INTEGER NOT NULL DEFAULT 0,
    "insignias" JSONB NOT NULL DEFAULT '[]',
    "emociones" JSONB NOT NULL DEFAULT '[]',
    "horasUso" JSONB NOT NULL DEFAULT '{}',
    "consentimientos" JSONB NOT NULL DEFAULT '{}',
    "actualizadoEn" DATETIME NOT NULL,
    CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Profile_zonaHabitualId_fkey" FOREIGN KEY ("zonaHabitualId") REFERENCES "Zone" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Profile_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Shift" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT,
    "autorId" TEXT NOT NULL,
    "zonaId" TEXT,
    "roomId" TEXT,
    "tipo" TEXT,
    "ubicacion" TEXT,
    "descripcion" TEXT NOT NULL,
    "transcripcion" TEXT NOT NULL,
    "personasAfectadas" INTEGER,
    "equipo" TEXT,
    "severidadIA" TEXT,
    "severidadFinal" TEXT,
    "confianza" REAL,
    "fuenteTriage" TEXT,
    "emocionInferida" TEXT,
    "provisional" BOOLEAN NOT NULL DEFAULT false,
    "emergencia" BOOLEAN NOT NULL DEFAULT false,
    "anonimo" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "protocoloId" TEXT,
    "fotoUrl" TEXT,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviadoEn" DATETIME,
    "cerradoEn" DATETIME,
    "actualizadoEn" DATETIME NOT NULL,
    CONSTRAINT "Report_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Report_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "Zone" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Report_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Report_protocoloId_fkey" FOREIGN KEY ("protocoloId") REFERENCES "Protocol" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReportEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reportId" TEXT NOT NULL,
    "actorId" TEXT,
    "deEstado" TEXT,
    "aEstado" TEXT NOT NULL,
    "nota" TEXT,
    "en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReportEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Protocol" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "codigo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "pasosInmediatos" JSONB NOT NULL DEFAULT '[]',
    "detalle" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CorrectiveAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reportId" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "plazo" DATETIME,
    "asignadaPorId" TEXT,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" DATETIME NOT NULL,
    CONSTRAINT "CorrectiveAction_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CorrectiveAction_asignadaPorId_fkey" FOREIGN KEY ("asignadaPorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VocabTerm" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "termino" TEXT NOT NULL,
    "normalizado" TEXT NOT NULL,
    "frecuencia" INTEGER NOT NULL DEFAULT 1,
    "areaId" TEXT,
    "profileId" TEXT,
    "creadoEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" DATETIME NOT NULL,
    CONSTRAINT "VocabTerm_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VocabTerm_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("userId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Recognition" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "deUserId" TEXT,
    "reportId" TEXT,
    "mensaje" TEXT,
    "en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Recognition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Recognition_deUserId_fkey" FOREIGN KEY ("deUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Recognition_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TelemetryEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reportId" TEXT,
    "sesionAnonima" TEXT NOT NULL,
    "etapa" TEXT NOT NULL,
    "fallo" BOOLEAN NOT NULL DEFAULT false,
    "latenciaMs" INTEGER,
    "turno" INTEGER,
    "confianza" REAL,
    "bargeIn" BOOLEAN,
    "grupoAuditoria" TEXT,
    "en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TelemetryEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Area_nombre_key" ON "Area"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Zone_areaId_nombre_key" ON "Zone"("areaId", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_nombre_key" ON "Shift"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Room_slug_key" ON "Room"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Room_zonaId_turnoId_key" ON "Room"("zonaId", "turnoId");

-- CreateIndex
CREATE UNIQUE INDEX "User_codigo_key" ON "User"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "User_qrToken_key" ON "User"("qrToken");

-- CreateIndex
CREATE INDEX "User_rol_idx" ON "User"("rol");

-- CreateIndex
CREATE INDEX "User_roomId_idx" ON "User"("roomId");

-- CreateIndex
CREATE UNIQUE INDEX "Report_clientId_key" ON "Report"("clientId");

-- CreateIndex
CREATE INDEX "Report_roomId_estado_creadoEn_idx" ON "Report"("roomId", "estado", "creadoEn");

-- CreateIndex
CREATE INDEX "Report_estado_creadoEn_idx" ON "Report"("estado", "creadoEn");

-- CreateIndex
CREATE INDEX "Report_zonaId_creadoEn_idx" ON "Report"("zonaId", "creadoEn");

-- CreateIndex
CREATE INDEX "Report_autorId_creadoEn_idx" ON "Report"("autorId", "creadoEn");

-- CreateIndex
CREATE INDEX "ReportEvent_reportId_en_idx" ON "ReportEvent"("reportId", "en");

-- CreateIndex
CREATE UNIQUE INDEX "Protocol_codigo_key" ON "Protocol"("codigo");

-- CreateIndex
CREATE INDEX "Protocol_tipo_activo_idx" ON "Protocol"("tipo", "activo");

-- CreateIndex
CREATE INDEX "CorrectiveAction_reportId_idx" ON "CorrectiveAction"("reportId");

-- CreateIndex
CREATE INDEX "CorrectiveAction_estado_idx" ON "CorrectiveAction"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "VocabTerm_areaId_termino_key" ON "VocabTerm"("areaId", "termino");

-- CreateIndex
CREATE UNIQUE INDEX "VocabTerm_profileId_termino_key" ON "VocabTerm"("profileId", "termino");

-- CreateIndex
CREATE INDEX "Recognition_userId_en_idx" ON "Recognition"("userId", "en");

-- CreateIndex
CREATE INDEX "TelemetryEvent_etapa_en_idx" ON "TelemetryEvent"("etapa", "en");

-- CreateIndex
CREATE INDEX "TelemetryEvent_sesionAnonima_idx" ON "TelemetryEvent"("sesionAnonima");
