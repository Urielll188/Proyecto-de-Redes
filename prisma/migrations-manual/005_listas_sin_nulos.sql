-- Las listas (etiquetas, zonas, módulos...) nunca quedan en NULL: Prisma las trata como lista vacía
-- y los filtros como "no tiene la etiqueta X" fallaban con NULL.
DO $$ DECLARE c record; BEGIN
  FOR c IN SELECT table_name, column_name FROM information_schema.columns
           WHERE table_schema = 'public' AND data_type = 'ARRAY' AND is_nullable = 'YES' LOOP
    EXECUTE format('UPDATE public.%I SET %I = ''{}'' WHERE %I IS NULL', c.table_name, c.column_name, c.column_name);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT ''{}'', ALTER COLUMN %I SET NOT NULL', c.table_name, c.column_name, c.column_name);
  END LOOP;
END $$;
