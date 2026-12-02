-- Con postgres.js, un parámetro «$n::jsonb» que recibe JSON.stringify(...) se guardaba como una cadena JSON
-- ('"{\"a\":1}"') en vez de como objeto (PGlite sí lo convertía, por eso no se vio en modo demo). La app ya
-- pasa siempre por «$n::text::jsonb»; esto repara las filas que pudieran haberse guardado mal. Idempotente:
-- solo toca valores cuyo tipo jsonb es 'string' y cuyo texto es un objeto o una lista JSON.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND data_type = 'jsonb'
  LOOP
    EXECUTE format(
      'UPDATE %I SET %I = (%I #>> ''{}'')::jsonb WHERE jsonb_typeof(%I) = ''string'' AND left(ltrim(%I #>> ''{}''), 1) IN (''{'', ''['')',
      c.table_name, c.column_name, c.column_name, c.column_name, c.column_name);
  END LOOP;
END $$;
