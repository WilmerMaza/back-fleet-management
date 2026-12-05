-- DT-04 / FE-04: precio de venta opcional en catálogo de servicios (mano de obra).
ALTER TABLE "service_types" ADD COLUMN "sale_price" DECIMAL(14, 2);
