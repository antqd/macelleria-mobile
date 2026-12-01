-- The API connects as the table owner. Supabase Data API roles get no table access.
DO $$
DECLARE
  app_schema text := current_schema();
  app_table text;
  api_role text;
BEGIN
  FOREACH app_table IN ARRAY ARRAY[
    'Category', 'Product', 'Promotion', 'BusinessSettings', 'DeliveryZone',
    'Customer', 'Order', 'OrderItem', 'StripeEvent', 'AdminUser', 'AdminSession',
    'AuditLog', 'CatalogImage', 'PushMessage', '_prisma_migrations'
  ] LOOP
    IF app_table = '_prisma_migrations' AND to_regclass(format('%I.%I', app_schema, app_table)) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', app_schema, app_table);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON %I.%I FROM %I', app_schema, app_table, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
