-- CreateTable
CREATE TABLE "procedimiento_inclusiones" (
    "id" UUID NOT NULL,
    "hijo_id" UUID NOT NULL,
    "padre_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "procedimiento_inclusiones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "procedimiento_inclusiones_padre_id_idx" ON "procedimiento_inclusiones"("padre_id");

-- CreateIndex
CREATE UNIQUE INDEX "procedimiento_inclusiones_hijo_id_padre_id_key" ON "procedimiento_inclusiones"("hijo_id", "padre_id");

-- AddForeignKey
ALTER TABLE "procedimiento_inclusiones" ADD CONSTRAINT "procedimiento_inclusiones_hijo_id_fkey" FOREIGN KEY ("hijo_id") REFERENCES "procedimientos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procedimiento_inclusiones" ADD CONSTRAINT "procedimiento_inclusiones_padre_id_fkey" FOREIGN KEY ("padre_id") REFERENCES "procedimientos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
