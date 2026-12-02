-- CreateEnum
CREATE TYPE "Role" AS ENUM ('operario', 'supervisor', 'hse', 'brigada', 'admin');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('verde', 'ambar', 'rojo');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('BORRADOR', 'ENVIADO', 'RECIBIDO', 'EN_ATENCION', 'CERRADO', 'ANULADO');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('PENDIENTE', 'EN_CURSO', 'HECHA');

-- CreateEnum
CREATE TYPE "Theme" AS ENUM ('oscuro', 'claro', 'sol');

-- CreateTable
CREATE TABLE "Area" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zone" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "horaInicio" TEXT NOT NULL,
    "horaFin" TEXT NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "zonaId" TEXT NOT NULL,
    "turnoId" TEXT NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "qrToken" TEXT,
    "rol" "Role" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "areaId" TEXT,
    "roomId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Profile" (
    "userId" TEXT NOT NULL,
    "ttsRate" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "ttsVolume" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "zonaHabitualId" TEXT,
    "turnoId" TEXT,
    "modoSilencio" BOOLEAN NOT NULL DEFAULT false,
    "tema" "Theme" NOT NULL DEFAULT 'oscuro',
    "adaptarEmocion" BOOLEAN NOT NULL DEFAULT true,
    "anonimoPorDefecto" BOOLEAN NOT NULL DEFAULT false,
    "palabrasPorMinuto" DOUBLE PRECISION,
    "racha" INTEGER NOT NULL DEFAULT 0,
    "insignias" JSONB NOT NULL DEFAULT '[]',
    "emociones" JSONB NOT NULL DEFAULT '[]',
    "horasUso" JSONB NOT NULL DEFAULT '{}',
    "consentimientos" JSONB NOT NULL DEFAULT '{}',
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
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
    "severidadIA" "Severity",
    "severidadFinal" "Severity",
    "confianza" DOUBLE PRECISION,
    "fuenteTriage" TEXT,
    "emocionInferida" TEXT,
    "provisional" BOOLEAN NOT NULL DEFAULT false,
    "emergencia" BOOLEAN NOT NULL DEFAULT false,
    "anonimo" BOOLEAN NOT NULL DEFAULT false,
    "estado" "ReportStatus" NOT NULL DEFAULT 'BORRADOR',
    "protocoloId" TEXT,
    "fotoUrl" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviadoEn" TIMESTAMP(3),
    "cerradoEn" TIMESTAMP(3),
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportEvent" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "actorId" TEXT,
    "deEstado" "ReportStatus",
    "aEstado" "ReportStatus" NOT NULL,
    "nota" TEXT,
    "en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Protocol" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "pasosInmediatos" JSONB NOT NULL DEFAULT '[]',
    "detalle" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Protocol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectiveAction" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "estado" "ActionStatus" NOT NULL DEFAULT 'PENDIENTE',
    "plazo" TIMESTAMP(3),
    "asignadaPorId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CorrectiveAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VocabTerm" (
    "id" TEXT NOT NULL,
    "termino" TEXT NOT NULL,
    "normalizado" TEXT NOT NULL,
    "frecuencia" INTEGER NOT NULL DEFAULT 1,
    "areaId" TEXT,
    "profileId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VocabTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recognition" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "deUserId" TEXT,
    "reportId" TEXT,
    "mensaje" TEXT,
    "en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Recognition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetryEvent" (
    "id" TEXT NOT NULL,
    "reportId" TEXT,
    "sesionAnonima" TEXT NOT NULL,
    "etapa" TEXT NOT NULL,
    "fallo" BOOLEAN NOT NULL DEFAULT false,
    "latenciaMs" INTEGER,
    "turno" INTEGER,
    "confianza" DOUBLE PRECISION,
    "bargeIn" BOOLEAN,
    "grupoAuditoria" TEXT,
    "en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelemetryEvent_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_zonaHabitualId_fkey" FOREIGN KEY ("zonaHabitualId") REFERENCES "Zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "Zone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_protocoloId_fkey" FOREIGN KEY ("protocoloId") REFERENCES "Protocol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveAction" ADD CONSTRAINT "CorrectiveAction_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveAction" ADD CONSTRAINT "CorrectiveAction_asignadaPorId_fkey" FOREIGN KEY ("asignadaPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabTerm" ADD CONSTRAINT "VocabTerm_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabTerm" ADD CONSTRAINT "VocabTerm_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recognition" ADD CONSTRAINT "Recognition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recognition" ADD CONSTRAINT "Recognition_deUserId_fkey" FOREIGN KEY ("deUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recognition" ADD CONSTRAINT "Recognition_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryEvent" ADD CONSTRAINT "TelemetryEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
