-- CreateTable
CREATE TABLE "equipo_repuestos" (
    "id" UUID NOT NULL,
    "equipo_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "cantidad_sugerida" DECIMAL(10,2),
    "observaciones" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "equipo_repuestos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equipo_repuestos_equipo_id_idx" ON "equipo_repuestos"("equipo_id");

-- CreateIndex
CREATE INDEX "equipo_repuestos_material_id_idx" ON "equipo_repuestos"("material_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipo_repuestos_equipo_id_material_id_key" ON "equipo_repuestos"("equipo_id", "material_id");

-- AddForeignKey
ALTER TABLE "equipo_repuestos" ADD CONSTRAINT "equipo_repuestos_equipo_id_fkey" FOREIGN KEY ("equipo_id") REFERENCES "equipos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipo_repuestos" ADD CONSTRAINT "equipo_repuestos_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materiales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
